// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// AppRoute: a page of an app, or a family of them, by path
//
// Paths are in the grammar server routes use (HttpRoute), so an
// ext writes both the same way (see spec/routes.md).
//

import type { Page } from "./ext-client.ts";

/**
 * A page of an app, or a family of them: its path, and how to
 * make it.
 */
export interface AppRoute {
  /**
   * Path for route, relative to the app: "/" for the app's home;
   * a `{name}` segment matches any one segment, "/sources/{id}";
   * a last segment of `*` matches the one or more segments left,
   * given to the handler joined by "/" as `args["*"]`.
   */
  readonly path: string;

  /** Handler for this route: makes its page. */
  readonly handler: AppRouteHandler;
}

/**
 * Return the page, given what the route's path matched; or
 * undefined if there is none, such as for an id that does not
 * exist, and Astra shows its Not found page. May return a
 * Promise, for a page that loads data first: Astra shows
 * "Loading..." until it settles. Throw, or reject, if the page
 * fails: Astra shows its Error page, or Not found for an
 * HttpError 404 (see fetch-json.ts).
 */
export type AppRouteHandler = (
  args: AppRouteArgs,
) => Page | undefined | Promise<Page | undefined>;

/**
 * The values a route's path matched, by name: each `{name}`, and
 * `*`.
 */
export type AppRouteArgs = Readonly<Record<string, string>>;
