// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppContext } from "./app-context.ts";
import type { AppRouteArgs } from "./app-route.ts";
import { HttpError } from "./fetch-json.ts";

/**
 * Base class for a page. Each navigation makes a new page,
 * with its own `cx`, and runs its lifecycle:
 *
 *  - `load()`: read anything else the page shows: its project
 *    and type defs are already on `cx`
 *  - `render()`: return its content: one element, which lays
 *    out the rest
 *
 * When the page leaves the screen, its `cx` ends, which stops
 * everything watched through it.
 *
 * Astra shows "Loading..." while a slow `load()` runs, and its
 * Error or Not found page in place of a page that fails.
 *
 *     class ProjPage extends Page {
 *       override render(): HTMLElement {
 *         const proj = this.cx.proj();
 *         return el("div", {}, el("h1", {}, proj.meta.name));
 *       }
 *     }
 */
export abstract class Page {

//////////////////////////////////////////////////////////////////////////
// Constructor
//////////////////////////////////////////////////////////////////////////

  /** @nodoc Framework use only. */
  constructor(cx: AppContext, args: AppRouteArgs) {
    this.cx = cx;
    this.args = args;
    this.#title = cx.app.name;
  }

  /** Context for this page. */
  readonly cx: AppContext;

  /** Route arguments for this page if applicable. */
  readonly args: AppRouteArgs;

//////////////////////////////////////////////////////////////////////////
// Lifecycle
//////////////////////////////////////////////////////////////////////////

  /** Current page title in browser tab. */
  get title(): string {
    return this.#title;
  }

  /** Set the page's title for the browser tab */
  setTitle(title: string): void {
    this.#title = title;
  }

  /** Async load any content before `render` is called. */
  async load(): Promise<void> {}

  /** Render and return the page's content. */
  abstract render(): HTMLElement;

  /**
   * Throw an HttpError 404, so Astra shows its Not found page:
   * for load() to call when the args name nothing.
   */
  notFound(): never {
    throw new HttpError(404, "Not Found");
  }

//////////////////////////////////////////////////////////////////////////
// Fields
//////////////////////////////////////////////////////////////////////////

  /** Title for the browser tab. */
  #title: string;
}
