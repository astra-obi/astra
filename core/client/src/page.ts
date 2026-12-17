// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Page: a page of an app, which a route shows (see
// spec/pages.md)
//
//   load()     reads what the page shows
//   render()   its content
//   onShow()   the content is on the screen
//   onHide()   the page is leaving
//
// An app's client routes name the Page subclass for each path.
// For each navigation, the router makes a new instance of it,
// with its own AppContext, loads it, shows "Loading..." if slow,
// and shows it as the whole page; it hides it when the user
// leaves, which ends its context, and so everything watched
// through it. When a page fails, the router shows its Error or
// Not found page in place of the whole page.
//

import type { App } from "./app.ts";
import type { AppContext } from "./app-context.ts";
import type { AppRouteArgs } from "./app-route.ts";
import type { Child } from "./dom.ts";
import { HttpError } from "./fetch-json.ts";

/**
 * Base class for a page of an app. `C` is the app's own
 * `App` subclass, so `app` has its methods:
 *
 *     class EntityPage extends Page<HelloApp> {
 *       override async load() {
 *         this.prefs = await this.app.prefs();  // HelloApp's own
 *       }
 *     }
 */
export abstract class Page<C extends App = App> {

//////////////////////////////////////////////////////////////////////////
// Constructor
//////////////////////////////////////////////////////////////////////////

  /** Ctor; made by the router, never by the app. */
  constructor(app: C, cx: AppContext, args: AppRouteArgs) {
    this.app = app;
    this.cx = cx;
    this.args = args;
    lives.set(this, { shown: false, hidden: false, rendered: false });
  }

  /** The app this page is in: its client side. */
  readonly app: C;

  /**
   * Context for this page: the project, live values, and who is
   * signed in. It ends when the page hides.
   */
  readonly cx: AppContext;

  /** What the route's path matched, by name. */
  readonly args: AppRouteArgs;

//////////////////////////////////////////////////////////////////////////
// Lifecycle
//////////////////////////////////////////////////////////////////////////

  /**
   * Read what the page shows, before render(). Throw, or reject,
   * if the page fails.
   */
  async load(): Promise<void> {}

  /** Return the page's content. */
  abstract render(): Child[];

  /**
   * Return the page's title, for the browser tab: called after
   * each render().
   */
  abstract title(): string;

  /** Called once the content is on the screen. */
  onShow(): void {}

  /**
   * Called when the page leaves the screen, always, whatever the
   * reason. Anything watched through `cx` stops by itself.
   */
  onHide(): void {}

  /**
   * Run load() and render() again, and show the new content in
   * place of the old, which stays until the new is ready. Does
   * nothing before the page has rendered, or once it has hidden.
   * If load() or render() fails, the page fails.
   */
  async refresh(): Promise<void> {
    const life = lifeOf(this);
    if (!life.rendered || life.hidden) {
      return;
    }
    try {
      await this.load();
    } catch (err) {
      life.host?.fail(this, err);
      return;
    }
    if (!life.hidden) {
      renderPage(this);
    }
  }

  /**
   * Throw an HttpError 404, so Astra shows its Not found page:
   * for load() to call when the args name nothing.
   */
  notFound(): never {
    throw new HttpError(404, "Not Found");
  }
}

//////////////////////////////////////////////////////////////////////////
// PageClass
//////////////////////////////////////////////////////////////////////////

/**
 * @nodoc A Page subclass, as an app's client route names it:
 * Astra makes each page by `new`. Its `app` is `never` so a page
 * of any app's own type, Page<HelloApp>, fits.
 */
export type PageClass = new (app: never, cx: AppContext, args: AppRouteArgs) => Page;

//////////////////////////////////////////////////////////////////////////
// Framework Use Only
//////////////////////////////////////////////////////////////////////////

/** @nodoc Where a page shows: the router. */
export interface PageHost {
  /** Called after `page` renders, before its content is shown. */
  rendered(page: Page): void;

  /** Show the error for `err`, which `page` failed with. */
  fail(page: Page, err: unknown): void;
}

/** A page's state in its lifecycle. */
interface Life {
  /** Whether onShow() has been called. */
  shown: boolean;

  /** Whether the page has hidden: it never shows again. */
  hidden: boolean;

  /** Whether it has rendered into its box at least once. */
  rendered: boolean;

  /** Its box, which render() fills. */
  box?: HTMLElement;

  /** Its host. */
  host?: PageHost;
}

/**
 * Each page's state, kept off the page, so no subclass can reach
 * it.
 */
const lives = new WeakMap<Page, Life>();

/** Return `page`'s state. */
function lifeOf(page: Page): Life {
  const life = lives.get(page);
  if (life === undefined) {
    throw new Error("astra: not a Page");
  }
  return life;
}

/**
 * @nodoc
 * Set where `page` shows: it renders into `box`, which the host
 * puts on the screen, and `host` shows its failures.
 */
export function setHost(page: Page, box: HTMLElement, host: PageHost): void {
  const life = lifeOf(page);
  life.box = box;
  life.host = host;
}

/**
 * @nodoc
 * Render `page` into its box; return whether it rendered. If
 * render() throws, the page fails, and this returns false.
 */
export function renderPage(page: Page): boolean {
  const life = lifeOf(page);
  let content: Child[];
  try {
    content = page.render();
    life.host?.rendered(page);
  } catch (err) {
    life.host?.fail(page, err);
    return false;
  }
  life.box?.replaceChildren(...content.filter((c): c is Node | string => c !== undefined && c !== false));
  life.rendered = true;
  return true;
}

/**
 * @nodoc
 * Show `page`, whose content is on the screen: call its
 * onShow(). If onShow() throws, the page fails.
 */
export function showPage(page: Page): void {
  const life = lifeOf(page);
  if (life.hidden || life.shown) {
    return;
  }
  life.shown = true;
  try {
    page.onShow();
  } catch (err) {
    life.host?.fail(page, err);
  }
}

/**
 * @nodoc
 * Hide `page`: end its context, and call its onHide() if it was
 * shown. A page hides once; it may not have shown. onHide()
 * failing is logged: the page hides anyway.
 */
export function hidePage(page: Page): void {
  const life = lifeOf(page);
  if (life.hidden) {
    return;
  }
  life.hidden = true;
  page.cx.end();
  if (life.shown) {
    try {
      page.onHide();
    } catch (err) {
      console.error("astra: page onHide failed", err);
    }
  }
}
