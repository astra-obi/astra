// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Router: shows the page for the URL, in the shell's content
//
//   /                  the first app (the URL becomes /app/{id})
//   /app/{id}/{path}   app {id}'s page at {path}
//
// Links to / and /app/... are followed in the page, without a reload; Back
// and Forward work through the browser's history.
//
// Each app's page is shown inside <div class="ext-{id}">, so an ext's CSS
// can put its rules inside @scope (.ext-{id}) and style only its own pages.
//

import { el } from "./dom.ts";
import type { App } from "./ext-client.ts";
import type { Shell } from "./shell.ts";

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

    // "/": the first app
    if (segs !== undefined && segs.length === 0) {
      const first = this.#apps.keys().next();
      if (first.done) {
        this.#showMessage("Astra", "No apps");
        return;
      }
      history.replaceState(null, "", `/app/${first.value}`);
      this.show();
      return;
    }

    // "/app/{id}/{path}"
    const app = segs?.[0] === "app" ? this.#apps.get(segs[1]) : undefined;
    if (segs === undefined || app === undefined) {
      this.#showMessage("Not found", "Not found");
      return;
    }
    this.#shell.setCurrentApp(segs[1]);
    let page: ReturnType<App["page"]>;
    try {
      page = app.page(segs.slice(2));
    } catch (err) {
      console.error(`astra: app ${segs[1]}: page failed`, err);
      this.#showMessage("Error", "This page failed to load");
      return;
    }
    if (page === undefined) {
      this.#showMessage("Not found", "Not found");
      return;
    }
    document.title = `${page.title} - Astra`;
    this.#shell.content.replaceChildren(el("div", { class: `ext-${segs[1]}` }, ...page.body));
  }

  /** Show a plain message in place of a page. */
  #showMessage(title: string, msg: string): void {
    document.title = `${title} - Astra`;
    this.#shell.content.replaceChildren(msg);
  }

  /** Follow a plain left click on a link to / or /app/... in the page. */
  #onClick = (e: MouseEvent): void => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!(a instanceof HTMLAnchorElement) || a.target !== "" || a.hasAttribute("download")) {
      return;
    }
    const url = new URL(a.href);
    if (url.origin !== location.origin || (url.pathname !== "/" && !url.pathname.startsWith("/app/"))) {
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
