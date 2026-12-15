// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// AppPage: a page of an app, with a lifecycle (spec/routes.md)
//
// An app's routes name the AppPage subclass for each path. For
// each navigation, the router makes a new instance of it, and:
//
//   load()     reads the data; Astra shows "Loading..." if slow
//   title()    the browser tab's title
//   render()   the page's content
//   onShow()   the content is on the screen: start anything live
//   onHide()   the page is leaving: stop it
//
// So a page's fields hold what load() read, for title() and
// render() to show. refresh() runs load() and render() again;
// every() runs a function on a timer, until the page hides.
//

import type { AppRouteArgs } from "./app-route.ts";
import type { Child } from "./dom.ts";
import type { ExtClient } from "./ext-client.ts";
import { HttpError } from "./fetch-json.ts";

/** Base class for a page of an app. */
export abstract class AppPage<C extends ExtClient = ExtClient> {

  /** The client side of the ext whose app this page is in. */
  readonly client: C;

  /** What the route's path matched, by name. */
  readonly args: AppRouteArgs;

  /** Ctor; made by the router, never by the ext. */
  constructor(client: C, args: AppRouteArgs) {
    this.client = client;
    this.args = args;
    lives.set(this, { shown: false, hidden: false, timers: new Set() });
  }

  // lifecycle: overridden by the page, called by Astra

  /**
   * Read what the page shows, before title() and render(). Astra
   * shows "Loading..." if it is slow. Throw, or reject, if the
   * page fails: Astra shows its Error page, or Not found for an
   * HttpError 404, as notFound() throws.
   */
  async load(): Promise<void> {}

  /** Return the page's title, for the browser tab. */
  abstract title(): string;

  /** Return the page's content. */
  abstract render(): Child[];

  /**
   * Called once the content is on the screen: start anything
   * live here, such as with every().
   */
  onShow(): void {}

  /**
   * Called when the page leaves the screen, always, whatever the
   * reason: stop anything onShow() started that every() does not
   * stop itself.
   */
  onHide(): void {}

  // for the page to use

  /**
   * Throw an HttpError 404, so Astra shows its Not found page:
   * for load() to call when the args name nothing.
   */
  notFound(): never {
    throw new HttpError(404, "Not Found");
  }

  /**
   * Run load() and render() again, and show the new content in
   * place of the old, which stays until the new is ready. Does
   * nothing once the page has hidden. If load() or render()
   * fails, Astra shows its Error page.
   */
  async refresh(): Promise<void> {
    const life = lifeOf(this);
    if (!life.shown || life.hidden || life.host === undefined) {
      return;
    }
    try {
      await this.load();
    } catch (err) {
      if (!life.hidden) {
        life.host.fail(this, err);
      }
      return;
    }
    if (!life.hidden) {
      life.host.render(this);
    }
  }

  /**
   * Run `fn` every `ms` milliseconds, until the page hides. A
   * failure is logged, and the timer goes on.
   */
  every(ms: number, fn: () => void | Promise<void>): void {
    const life = lifeOf(this);
    if (life.hidden) {
      return;
    }
    const timer = setInterval(() => {
      Promise.resolve().then(fn).catch((err) => {
        console.error(`astra: ext ${this.client.ext.id}: page timer failed`, err);
      });
    }, ms);
    life.timers.add(timer);
  }
}

/**
 * An AppPage subclass, as an app's route names it: Astra makes
 * each page by `new`. Its `client` is `never` so a page of any
 * ext's own client type, AppPage<HelloClient>, fits.
 */
export type AppPageClass = new (client: never, args: AppRouteArgs) => AppPage;

//////////////////////////////////////////////////////////////////////////
// Astra's side: how the router drives a page; not for exts
//////////////////////////////////////////////////////////////////////////

/** Where a page shows: the router, for showPage. */
export interface PageHost {
  /** Show `page`'s title and content, rendered now. */
  render(page: AppPage): void;

  /** Show the Error page for `err`, which `page` failed with. */
  fail(page: AppPage, err: unknown): void;
}

/** A page's state in its lifecycle. */
interface Life {
  /** Whether onShow() has been called. */
  shown: boolean;

  /**
   * Whether the page has hidden: no more refreshes or timers.
   */
  hidden: boolean;

  /** The timers every() started, for hidePage to stop. */
  timers: Set<ReturnType<typeof setInterval>>;

  /** Where the page shows, once it has. */
  host?: PageHost;
}

/**
 * Each page's state, kept off the page, so no subclass can reach
 * it.
 */
const lives = new WeakMap<AppPage, Life>();

/** Return `page`'s state. */
function lifeOf(page: AppPage): Life {
  const life = lives.get(page);
  if (life === undefined) {
    throw new Error("astra: not an AppPage");
  }
  return life;
}

/**
 * Mark `page` shown, in `host`, and call its onShow(); its
 * content is already on the screen. Throw if onShow() does.
 */
export function showPage(page: AppPage, host: PageHost): void {
  const life = lifeOf(page);
  life.shown = true;
  life.host = host;
  page.onShow();
}

/**
 * Hide `page`: call its onHide() if it was shown, and stop its
 * timers. A page hides once; it may not have shown, if another
 * page was asked for while it loaded. onHide() failing is
 * logged: the page hides anyway.
 */
export function hidePage(page: AppPage): void {
  const life = lifeOf(page);
  if (life.hidden) {
    return;
  }
  life.hidden = true;
  for (const timer of life.timers) {
    clearInterval(timer);
  }
  life.timers.clear();
  if (life.shown) {
    try {
      page.onHide();
    } catch (err) {
      console.error(`astra: ext ${page.client.ext.id}: page onHide failed`, err);
    }
  }
}
