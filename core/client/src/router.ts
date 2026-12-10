// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Router: shows the page for the URL, in the shell's content
//
//   /proj/{proj}                   the first app (the URL becomes its page)
//   /proj/{proj}/app/{id}/{path}   app {id}'s page at {path}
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
      const result = app.page(segs.slice(4));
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

/** A path's decoded segments ("/" is none), or undefined if it will not decode. */
function splitPath(path: string): string[] | undefined {
  try {
    return path.split("/").filter((s) => s !== "").map(decodeURIComponent);
  } catch {
    return undefined;
  }
}
