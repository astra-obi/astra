// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// AppPage: a page of an app: a Comp that a route shows (see
// spec/pages.md)
//
// An app's routes name the AppPage subclass for each path. For
// each navigation, the router makes a new instance of it, loads
// it, shows "Loading..." if slow, and shows it as the whole
// page; it hides it when the user leaves. Over Comp, a page has
// what the route gave it, a title for the browser tab, and
// notFound(); and when it fails, the router shows its Error or
// Not found page in place of the whole page.
//

import type { AppRouteArgs } from "./app-route.ts";
import { Comp } from "./comp.ts";
import type { ExtClient } from "./ext-client.ts";
import { HttpError } from "./fetch-json.ts";

/** Base class for a page of an app. */
export abstract class AppPage<C extends ExtClient = ExtClient> extends Comp {

  /** The client side of the ext whose app this page is in. */
  readonly client: C;

  /** What the route's path matched, by name. */
  readonly args: AppRouteArgs;

  /** Ctor; made by the router, never by the ext. */
  constructor(client: C, args: AppRouteArgs) {
    super();
    this.client = client;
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
 * An AppPage subclass, as an app's route names it: Astra makes
 * each page by `new`. Its `client` is `never` so a page of any
 * ext's own client type, AppPage<HelloClient>, fits.
 */
export type AppPageClass = new (client: never, args: AppRouteArgs) => AppPage;
