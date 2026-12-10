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

import { el } from "./dom.ts";
import type { App } from "./ext-client.ts";
import type { Shell } from "./shell.ts";
import { appUrl, projIdOf } from "./urls.ts";

export class Router {
  /** The shell the pages show in. */
  readonly #shell: Shell;

  /** The apps, by ext id, in astra.json order. */
  readonly #apps: ReadonlyMap<string, App>;

  /** Ctor; starts following links and history. */
  constructor(shell: Shell, apps: ReadonlyMap<string, App>) {
    this.#shell = shell;
    this.#apps = apps;
    document.addEventListener("click", this.#onClick);
    window.addEventListener("popstate", () => this.show());
  }

  /** Go to `path`, adding it to the history, and show its page. */
  navigate(path: string): void {
    history.pushState(null, "", path);
    this.show();
  }

  /** Show the page for the current URL. */
  show(): void {
    const segs = splitPath(location.pathname);
    if (segs === undefined || segs[0] !== "proj" || segs.length < 2) {
      this.#showMessage("Not found", "Not found");
      return;
    }

    // "/proj/{proj}": the first app
    if (segs.length === 2) {
      const first = this.#apps.keys().next();
      if (first.done) {
        this.#showMessage("Astra", "No apps");
        return;
      }
      history.replaceState(null, "", appUrl(first.value));
      this.show();
      return;
    }

    // "/proj/{proj}/app/{id}/{path}"
    const id = segs[3];
    const app = segs[2] === "app" ? this.#apps.get(id) : undefined;
    if (app === undefined) {
      this.#showMessage("Not found", "Not found");
      return;
    }
    this.#shell.setCurrentApp(id);
    let page: ReturnType<App["page"]>;
    try {
      page = app.page(segs.slice(4));
    } catch (err) {
      console.error(`astra: app ${id}: page failed`, err);
      this.#showMessage("Error", "This page failed to load");
      return;
    }
    if (page === undefined) {
      this.#showMessage("Not found", "Not found");
      return;
    }
    document.title = `${page.title} - Astra`;
    this.#shell.content.replaceChildren(el("div", { class: `ext-${id}` }, ...page.body));
  }

  /** Show a plain message in place of a page. */
  #showMessage(title: string, msg: string): void {
    document.title = `${title} - Astra`;
    this.#shell.content.replaceChildren(msg);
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
