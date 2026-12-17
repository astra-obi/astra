// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Page: a page of an app: a Comp that a route shows (see
// spec/pages.md)
//
// An app's client routes name the Page subclass for each path.
// For each navigation, the router makes a new instance of it,
// loads it, shows "Loading..." if slow, and shows it as the
// whole page; it hides it when the user leaves. Over Comp, a
// page has what the route gave it, a title for the browser tab,
// and notFound(); and when it fails, the router shows its Error
// or Not found page in place of the whole page.
//

import { Comp } from "./comp.ts";
import type { App } from "./app.ts";
import type { AppRouteArgs } from "./app-route.ts";
import { HttpError } from "./fetch-json.ts";

/**
 * Base class for a page of an app. `C` is the app's own
 * `App` subclass, so `app` has its methods:
 *
 *     class EntityPage extends Page<HelloApp> {
 *       override async load() {
 *         this.data = await this.app.data();
 *       }
 *     }
 */
export abstract class Page<C extends App = App> extends Comp {

  /** The app this page is in: its client side. */
  readonly app: C;

  /** What the route's path matched, by name. */
  readonly args: AppRouteArgs;

  /** Ctor; made by the router, never by the app. */
  constructor(app: C, args: AppRouteArgs) {
    super();
    this.app = app;
    this.args = args;
  }

  /**
   * Return the page's title, for the browser tab: called after
   * each render().
   */
  abstract title(): string;

  /**
   * Throw an HttpError 404, so Astra shows its Not found page:
   * for load() to call when the args name nothing.
   */
  notFound(): never {
    throw new HttpError(404, "Not Found");
  }
}

/**
 * A Page subclass, as an app's client route names it: Astra
 * makes each page by `new`. Its `client` is `never` so a page of
 * any app's own client type, Page<HelloApp>, fits.
 */
export type PageClass = new (app: never, args: AppRouteArgs) => Page;
