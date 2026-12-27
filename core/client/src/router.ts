// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Router: shows the page for the URL, in the shell's content
//
//   /proj/{proj}                   the first app (the URL becomes its page)
//   /proj/{proj}/app/{id}/{path}   app {id}'s page at {path}
//
// For an app's page, the router takes off /proj/{proj}/app/{id},
// picks app {id}, and matches the rest, {path}, against the
// app's client routes (App.routes), in order; the first
// that matches makes the page. See spec/routes.md.
//
// The server redirects / to /proj/{proj}. Links within the current project
// are followed in the page, without a reload; Back and Forward work through
// the browser's history. A link to another project loads the page anew, so
// nothing from one project is left in the next.
//
// A page a link goes to shows from the top; one gone Back or
// Forward to scrolls to where it was left. The content scrolls
// on its own, so the sidebar stays as it was scrolled.
//
// Each app's page is shown inside <div class="app-{id}">, so an app's CSS
// can put its rules inside @scope (.app-{id}) and style only its own pages.
// So is its sidebar (App.sidebar), which the router asks for when the app
// becomes current, and keeps while the app's pages change. A new
// sidebar goes on the screen with the content that comes next, so
// the old page never shows beside the new app's sidebar, or
// without its own.
//
// A page that is not found, or fails, shows Astra's Not found or
// Error page (error-page.ts) instead. The router drives each
// page's lifecycle (page.ts): it loads and renders the page
// once, and ends its context before it shows the next.
//
// While the next page loads, the shell dims the one leaving,
// which no longer takes clicks; a bar slides along the header's
// bottom edge if it is slow, and a spinner shows over it if it
// is slower still; what comes next fades in (shell.ts).
//

import type { Proj } from "@astra-obi/shared/proj";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import { html } from "./dom.ts";
import { errorPage, type MessagePage, notFoundPage } from "./error-page.ts";
import type { App } from "./app.ts";
import type { AppRoute, AppRouteArgs } from "./app-route.ts";
import { HttpError } from "./fetch-json.ts";
import { AppContext } from "./app-context.ts";
import type { Page } from "./page.ts";
import type { Session } from "./session.ts";
import type { Shell } from "./shell.ts";
import { pageUrl, projIdOf } from "./urls.ts";

/** An app with pages: its client side, which its pages get, and its routes. */
export interface RouterApp {
  /** The app's client side. */
  readonly app: App;

  /** Its routes, as `app.routes()` gave them at startup. */
  readonly routes: readonly AppRoute[];
}

export class Router {
  /** The shell the pages show in. */
  readonly #shell: Shell;

  /** What the UI shares across pages, for each page's context. */
  readonly #session: Session;

  /** The apps, by app id, in astra.json order. */
  readonly #apps: ReadonlyMap<string, RouterApp>;

  /** Count of pages asked for: a page that loads shows only if none was asked for since. */
  #shown = 0;

  /** Each app's routes, compiled on first use, by app id. */
  readonly #routes = new Map<string, CompiledRoute[]>();

  /**
   * The app page on the screen, if any: hidden when the next is
   * asked for.
   */
  #current: Page | undefined;

  /** Id of the app whose sidebar is shown, or undefined if none is. */
  #sidebarApp: string | undefined;

  /** Context of the sidebar shown, ended when it hides. */
  #sidebarCx: AppContext | undefined;

  /**
   * The sidebar to show with the next content, if the app
   * changes: shown by #swapSidebar.
   */
  #sidebarNext: (() => void) | undefined;

  /**
   * Where the content was scrolled to on each history entry, by
   * its key, since the UI loaded.
   */
  readonly #scrolls = new Map<string, number>();

  /** Where the content scrolls to when the next shows. */
  #scrollTo = 0;

  /** Ctor; starts following links, history, and scrolling. */
  constructor(shell: Shell, session: Session, apps: ReadonlyMap<string, RouterApp>) {
    this.#shell = shell;
    this.#session = session;
    this.#apps = apps;
    history.scrollRestoration = "manual";
    if (entryKey() === undefined) {
      history.replaceState({ key: newKey() }, "");
    }
    document.addEventListener("click", this.#onClick);
    window.addEventListener("popstate", () => void this.show());
    shell.content.addEventListener("scroll", () => this.#keepScroll(), { passive: true });
  }

  /** Go to `path`, adding it to the history, and show its page. */
  navigate(path: string): void {
    history.pushState({ key: newKey() }, "", path);
    void this.show();
  }

  /** Show the page for the current URL. */
  async show(): Promise<void> {
    const shown = ++this.#shown;
    this.#scrollTo = this.#scrolls.get(entryKey() ?? "") ?? 0;
    this.#sidebarNext = undefined;
    this.#hideCurrent();
    this.#shell.dimContent();
    this.#shell.startLoading();
    const segs = splitPath(location.pathname);
    if (segs === undefined || segs[0] !== "proj" || segs.length < 2) {
      this.#hideSidebar();
      this.#renderMessage(notFoundPage());
      return;
    }

    // "/proj/{proj}": the first app
    if (segs.length === 2) {
      const first = this.#apps.keys().next();
      if (first.done) {
        this.#hideSidebar();
        this.#renderMessage({ title: "No apps", body: [document.createTextNode("No apps")] });
        return;
      }
      history.replaceState(history.state, "", pageUrl(first.value));
      return this.show();
    }

    // "/proj/{proj}/app/{id}/{path}"
    const id = segs[3];
    const app = segs[2] === "app" ? this.#apps.get(id) : undefined;
    if (app === undefined) {
      this.#hideSidebar();
      this.#renderMessage(notFoundPage());
      return;
    }
    this.#shell.setCurrentApp(id);

    // read the project and type defs, make the page, and load it
    let page: Page | undefined;
    try {
      const [proj, typeDefs] = await Promise.all([this.#session.proj(), this.#session.typeDefs()]);
      if (shown === this.#shown) {
        this.#sidebarNext = () => this.#showSidebar(id, app, proj, typeDefs);
      }
      page = this.#pageAt(id, app, segs.slice(4), proj, typeDefs);
      await page?.load();
      if (page === undefined) {
        this.#renderMessage(notFoundPage());
        return;
      }
    } catch (err) {
      if (page !== undefined) {
        page.cx.end();
      }
      if (shown === this.#shown) {
        logFailure(id, err);
        this.#renderMessage(errorPage(err));
      }
      return;
    }

    // show it, unless another page was asked for meanwhile:
    // render it into its app's div, and put that on the screen
    if (shown !== this.#shown) {
      page.cx.end();
      return;
    }
    let content: HTMLElement;
    try {
      content = page.render();
    } catch (err) {
      page.cx.end();
      logFailure(id, err);
      this.#renderMessage(errorPage(err));
      return;
    }
    this.#current = page;
    document.title = `${page.title} - ${this.#session.brand.name}`;
    this.#swapSidebar();
    this.#shell.stopLoading();
    this.#setContent(html`<div class="app-${id}">${content}</div>`);
  }

  /**
   * Put `nodes` on the screen as the content, scrolled to where
   * its history entry was left, or the top if it is new.
   */
  #setContent(...nodes: Node[]): void {
    this.#shell.setContent(...nodes);
    this.#shell.content.scrollTo(0, this.#scrollTo);
    this.#keepScroll();
  }

  /** Keep the content's scroll, for its history entry. */
  #keepScroll(): void {
    const key = entryKey();
    if (key !== undefined) {
      this.#scrolls.set(key, this.#shell.content.scrollTop);
    }
  }

  /**
   * Return a new page for `segs` of app `id`: of the
   * first of its routes whose path matches; undefined if none
   * does. Throw if one of its routes' paths is malformed.
   */
  #pageAt(id: string, app: RouterApp, segs: string[], proj: Proj, typeDefs: TypeDefs): Page | undefined {
    let routes = this.#routes.get(id);
    if (routes === undefined) {
      routes = app.routes.map(compileRoute);
      this.#routes.set(id, routes);
    }
    for (const { route, match } of routes) {
      const args = match(segs);
      if (args !== undefined) {
        return new route.page(new AppContext(this.#session, app.app.info, proj, typeDefs), args);
      }
    }
    return undefined;
  }

  /**
   * Show app `id`'s sidebar, unless it is already shown: a new
   * one each time the app becomes current. An app with none, or
   * whose sidebar fails, shows none.
   */
  #showSidebar(id: string, app: RouterApp, proj: Proj, typeDefs: TypeDefs): void {
    if (this.#sidebarApp === id) {
      return;
    }
    this.#hideSidebar();
    const cx = new AppContext(this.#session, app.app.info, proj, typeDefs);
    let elem: HTMLElement | null = null;
    try {
      elem = app.app.sidebar(cx);
    } catch (err) {
      console.error(`astra: app ${id}: sidebar failed`, err);
    }
    this.#sidebarApp = id;
    if (elem === null) {
      cx.end();
      return;
    }
    this.#sidebarCx = cx;
    this.#shell.setSidebar(html`<div class="app-${id}">${elem}</div>`);
  }

  /** Show the sidebar waiting to go with the next content, if any. */
  #swapSidebar(): void {
    const next = this.#sidebarNext;
    this.#sidebarNext = undefined;
    next?.();
  }

  /** Hide the sidebar on the screen, if any, and end its context. */
  #hideSidebar(): void {
    this.#sidebarCx?.end();
    this.#sidebarCx = undefined;
    this.#sidebarApp = undefined;
    this.#shell.setSidebar(null);
  }

  /** Hide the app page on the screen, if any. */
  #hideCurrent(): void {
    if (this.#current !== undefined) {
      this.#current.cx.end();
      this.#current = undefined;
    }
  }

  /** Show one of Astra's pages: Not found, Error. */
  #renderMessage(page: MessagePage): void {
    document.title = `${page.title} - ${this.#session.brand.name}`;
    this.#shell.stopLoading();
    this.#swapSidebar();
    this.#setContent(...page.body);
  }

  /**
   * Follow a plain left click on a link within the current
   * project in the page, in HTML or in an SVG drawing.
   */
  #onClick = (e: MouseEvent): void => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (a === null || (a.getAttribute("target") ?? "") !== "" || a.hasAttribute("download")) {
      return;
    }
    const url = new URL(a.getAttribute("href")!, location.href);
    const proj = projIdOf(url.pathname);
    if (url.origin !== location.origin || proj === undefined || proj !== projIdOf(location.pathname)) {
      return;
    }
    e.preventDefault();
    this.navigate(url.pathname + url.search + url.hash);
  };
}

/** An app's route, ready to match against a URL's segments. */
interface CompiledRoute {
  /** The route, as the app gave it. */
  readonly route: AppRoute;

  /**
   * Return the args if `segs` fit the route's path, else
   * undefined.
   */
  readonly match: (segs: string[]) => AppRouteArgs | undefined;
}

/**
 * Return `route` compiled for matching. Throw if its path is
 * malformed.
 */
function compileRoute(route: AppRoute): CompiledRoute {
  const pattern = splitPath(route.path);
  if (pattern === undefined) {
    throw new Error(`bad route path: ${route.path}`);
  }
  const isArg = (p: string) => p.startsWith("{") && p.endsWith("}");
  const starIndex = pattern.indexOf("*");
  if (starIndex !== -1 && starIndex !== pattern.length - 1) {
    throw new Error(`bad route path: * must be last: ${route.path}`);
  }
  const hasStar = starIndex !== -1;
  const fixed = hasStar ? pattern.slice(0, -1) : pattern;

  const match = (segs: string[]): AppRouteArgs | undefined => {
    if (hasStar ? segs.length <= fixed.length : segs.length !== fixed.length) {
      return undefined;
    }
    const args: Record<string, string> = {};
    if (hasStar) {
      args["*"] = segs.slice(fixed.length).join("/");
    }
    for (let i = 0; i < fixed.length; i++) {
      const p = fixed[i];
      if (isArg(p)) {
        args[p.slice(1, -1)] = segs[i];
      } else if (p !== segs[i]) {
        return undefined;
      }
    }
    return args;
  };
  return { route, match };
}

/**
 * Log that app `id`'s page failed with `err`; not for a 404,
 * which is a page saying it is not found, not a failure.
 */
function logFailure(id: string, err: unknown): void {
  if (!(err instanceof HttpError && err.status === 404)) {
    console.error(`astra: app ${id}: page failed`, err);
  }
}

/** A path's decoded segments ("/" is none), or undefined if it will not decode. */
function splitPath(path: string): string[] | undefined {
  try {
    return path.split("/").filter((s) => s !== "").map(decodeURIComponent);
  } catch {
    return undefined;
  }
}

/**
 * Return the key of the current history entry, which the router
 * gives each, or undefined if it has none.
 */
function entryKey(): string | undefined {
  const state: unknown = history.state;
  if (typeof state === "object" && state !== null && "key" in state && typeof state.key === "string") {
    return state.key;
  }
  return undefined;
}

/**
 * Return a new key for a history entry, unlike those of entries
 * before a reload.
 */
function newKey(): string {
  return `${Date.now().toString(36)}.${(++keys).toString(36)}`;
}

/** The count of keys made since the UI loaded. */
let keys = 0;
