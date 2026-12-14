// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Router: shows the page for the URL, in the shell's content
//
//   /proj/{proj}                   the first app (the URL becomes its page)
//   /proj/{proj}/app/{id}/{path}   app {id}'s page at {path}
//
// For an app's page, the router takes off /proj/{proj}/app/{id},
// picks app {id}, and matches the rest, {path}, against the
// app's routes (App.routes), in order; the first that matches
// makes the page. See spec/routes.md.
//
// The server redirects / to /proj/{proj}. Links within the current project
// are followed in the page, without a reload; Back and Forward work through
// the browser's history. A link to another project loads the page anew, so
// nothing from one project is left in the next.
//
// Each app's page is shown inside <div class="ext-{id}">, so an ext's CSS
// can put its rules inside @scope (.ext-{id}) and style only its own pages.
//
// A page that is not found, or fails, shows Astra's Not found or Error page
// (error-page.ts) instead; a page that loads shows "Loading..." until it is
// ready.
//

import type { AppRoute, AppRouteArgs } from "./app-route.ts";
import { el } from "./dom.ts";
import { errorPage, loadingPage, notFoundPage } from "./error-page.ts";
import type { App, Page } from "./ext-client.ts";
import type { Shell } from "./shell.ts";
import { appUrl, projIdOf } from "./urls.ts";

export class Router {
  /** The shell the pages show in. */
  readonly #shell: Shell;

  /** The apps, by ext id, in astra.json order. */
  readonly #apps: ReadonlyMap<string, App>;

  /** Count of pages asked for: a page that loads shows only if none was asked for since. */
  #shown = 0;

  /** Each app's routes, compiled on first use, by ext id. */
  readonly #routes = new Map<string, CompiledAppRoute[]>();

  /** Ctor; starts following links and history. */
  constructor(shell: Shell, apps: ReadonlyMap<string, App>) {
    this.#shell = shell;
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
    const segs = splitPath(location.pathname);
    if (segs === undefined || segs[0] !== "proj" || segs.length < 2) {
      this.#render(notFoundPage());
      return;
    }

    // "/proj/{proj}": the first app
    if (segs.length === 2) {
      const first = this.#apps.keys().next();
      if (first.done) {
        this.#render({ title: "Astra", body: ["No apps"] });
        return;
      }
      history.replaceState(null, "", appUrl(first.value));
      return this.show();
    }

    // "/proj/{proj}/app/{id}/{path}"
    const id = segs[3];
    const app = segs[2] === "app" ? this.#apps.get(id) : undefined;
    if (app === undefined) {
      this.#render(notFoundPage());
      return;
    }
    this.#shell.setCurrentApp(id);
    let page: Page | undefined;
    try {
      const result = this.#page(id, app, segs.slice(4));
      if (result instanceof Promise) {
        this.#render(loadingPage());
        page = await result;
      } else {
        page = result;
      }
    } catch (err) {
      if (shown === this.#shown) {
        console.error(`astra: app ${id}: page failed`, err);
        this.#render(errorPage(err));
      }
      return;
    }
    if (shown !== this.#shown) {
      return;
    }
    this.#render(page ?? notFoundPage(), page === undefined ? undefined : id);
  }

  /**
   * Return the page at `segs` of app `app`, ext `id`: from the
   * first of its routes whose path matches; undefined if none
   * does. Throw if one of its routes' paths is malformed.
   */
  #page(id: string, app: App, segs: string[]): Page | undefined | Promise<Page | undefined> {
    let routes = this.#routes.get(id);
    if (routes === undefined) {
      routes = app.routes.map(compileRoute);
      this.#routes.set(id, routes);
    }
    for (const { route, match } of routes) {
      const args = match(segs);
      if (args !== undefined) {
        return route.handler(args);
      }
    }
    return undefined;
  }

  /** Show `page` in the shell's content, inside app `app`'s div if given. */
  #render(page: Page, app?: string): void {
    document.title = `${page.title} - Astra`;
    const body = app === undefined ? page.body : [el("div", { class: `ext-${app}` }, ...page.body)];
    this.#shell.content.replaceChildren(...body);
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
interface CompiledAppRoute {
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
function compileRoute(route: AppRoute): CompiledAppRoute {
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

/** A path's decoded segments ("/" is none), or undefined if it will not decode. */
function splitPath(path: string): string[] | undefined {
  try {
    return path.split("/").filter((s) => s !== "").map(decodeURIComponent);
  } catch {
    return undefined;
  }
}
