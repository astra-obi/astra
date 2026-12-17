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
// Each app's page is shown inside <div class="app-{id}">, so an app's CSS
// can put its rules inside @scope (.app-{id}) and style only its own pages.
//
// A page that is not found, or fails, shows Astra's Not found or
// Error page (error-page.ts) instead; a page slow to load shows
// "Loading..." until it is ready. The router drives each page's
// lifecycle (page.ts): it hides the page on the screen before it
// shows the next.
//

import { el } from "./dom.ts";
import { errorPage, loadingPage, type MessagePage, notFoundPage } from "./error-page.ts";
import type { App } from "./app.ts";
import type { AppRoute, AppRouteArgs } from "./app-route.ts";
import { HttpError } from "./fetch-json.ts";
import { AppContext } from "./app-context.ts";
import { hidePage, type Page, type PageHost, renderPage, setHost, showPage } from "./page.ts";
import type { Session } from "./session.ts";
import type { Shell } from "./shell.ts";
import { pageUrl, projIdOf } from "./urls.ts";

/**
 * How long a page may load before the router shows "Loading...",
 * in ms: a page quicker than this shows with no flash.
 */
const LOADING_DELAY = 200;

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

  /**
   * The pages' host: sets the browser tab's title as each renders,
   * and shows the Error page when one fails.
   */
  readonly #host: PageHost = {
    rendered: (page) => {
      if (page === this.#current) {
        document.title = `${page.title()} - Astra`;
      }
    },
    fail: (page, err) => this.#fail(page, err),
  };

  /** Ctor; starts following links and history. */
  constructor(shell: Shell, session: Session, apps: ReadonlyMap<string, RouterApp>) {
    this.#shell = shell;
    this.#session = session;
    this.#apps = apps;
    document.addEventListener("click", this.#onClick);
    window.addEventListener("popstate", () => void this.show());
  }

  /** Go to `path`, adding it to the history, and show its page. */
  navigate(path: string): void {
    history.pushState(null, "", path);
    void this.show();
  }

  /** Show the page for the current URL. */
  async show(): Promise<void> {
    const shown = ++this.#shown;
    this.#hideCurrent();
    const segs = splitPath(location.pathname);
    if (segs === undefined || segs[0] !== "proj" || segs.length < 2) {
      this.#renderMessage(notFoundPage());
      return;
    }

    // "/proj/{proj}": the first app
    if (segs.length === 2) {
      const first = this.#apps.keys().next();
      if (first.done) {
        this.#renderMessage({ title: "Astra", body: [document.createTextNode("No apps")] });
        return;
      }
      history.replaceState(null, "", pageUrl(first.value));
      return this.show();
    }

    // "/proj/{proj}/app/{id}/{path}"
    const id = segs[3];
    const app = segs[2] === "app" ? this.#apps.get(id) : undefined;
    if (app === undefined) {
      this.#renderMessage(notFoundPage());
      return;
    }
    this.#shell.setCurrentApp(id);

    // make the page, and load it
    let page: Page | undefined;
    try {
      page = this.#pageAt(id, app, segs.slice(4));
      if (page === undefined) {
        this.#renderMessage(notFoundPage());
        return;
      }
      await this.#load(page, shown);
    } catch (err) {
      if (page !== undefined) {
        hidePage(page);
      }
      if (shown === this.#shown) {
        logFailure(id, err);
        this.#renderMessage(errorPage(err));
      }
      return;
    }

    // show it, unless another page was asked for meanwhile: render
    // it into its app's div, put that on the screen, and show it
    if (shown !== this.#shown) {
      hidePage(page);
      return;
    }
    this.#current = page;
    const box = el("div", { class: `app-${id}` });
    setHost(page, box, this.#host);
    if (!renderPage(page)) {
      return;
    }
    this.#shell.content.replaceChildren(box);
    showPage(page);
  }

  /**
   * Return a new page for `segs` of app `id`: of the
   * first of its routes whose path matches; undefined if none
   * does. Throw if one of its routes' paths is malformed.
   */
  #pageAt(id: string, app: RouterApp, segs: string[]): Page | undefined {
    let routes = this.#routes.get(id);
    if (routes === undefined) {
      routes = app.routes.map(compileRoute);
      this.#routes.set(id, routes);
    }
    for (const { route, match } of routes) {
      const args = match(segs);
      if (args !== undefined) {
        return new route.page(app.app as never, new AppContext(this.#session), args);
      }
    }
    return undefined;
  }

  /**
   * Load `page`, showing "Loading..." if it takes longer than
   * LOADING_DELAY, and page `shown` is still the one asked for.
   * Throw if its load() does.
   */
  async #load(page: Page, shown: number): Promise<void> {
    const timer = setTimeout(() => {
      if (shown === this.#shown) {
        this.#renderMessage(loadingPage());
      }
    }, LOADING_DELAY);
    try {
      await page.load();
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Hide `page`, which failed with `err`, and show the Error
   * page for it, if it is still the page on the screen.
   */
  #fail(page: Page, err: unknown): void {
    logFailure(page.app.info.id, err);
    hidePage(page);
    if (page === this.#current) {
      this.#current = undefined;
      this.#renderMessage(errorPage(err));
    }
  }

  /** Hide the app page on the screen, if any. */
  #hideCurrent(): void {
    if (this.#current !== undefined) {
      hidePage(this.#current);
      this.#current = undefined;
    }
  }

  /** Show one of Astra's pages: Not found, Error, Loading. */
  #renderMessage(page: MessagePage): void {
    document.title = `${page.title} - Astra`;
    this.#shell.content.replaceChildren(...page.body);
  }

  /** Follow a plain left click on a link within the current project in the page. */
  #onClick = (e: MouseEvent): void => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!(a instanceof HTMLAnchorElement) || a.target !== "" || a.hasAttribute("download")) {
      return;
    }
    const url = new URL(a.href);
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
