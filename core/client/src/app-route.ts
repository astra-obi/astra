// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// AppRoute: a path of an app, and the page it shows
//
// Paths are in the grammar server routes use (HttpRoute), so an
// ext writes both the same way (see spec/routes.md).
//

import type { AppPageClass } from "./app-page.ts";

/**
 * A path of an app, and the page it shows. One page may serve
 * several routes, telling them apart by what their paths match.
 */
export interface AppRoute {
  /**
   * Path for route, relative to the app: "/" for the app's home;
   * a `{name}` segment matches any one segment, "/sources/{id}";
   * a last segment of `*` matches the one or more segments left,
   * given to the page joined by "/" as `args["*"]`.
   */
  readonly path: string;

  /**
   * The page this route shows: an AppPage subclass, which Astra
   * makes for each navigation, given what the path matched.
   */
  readonly page: AppPageClass;
}

/**
 * The values a route's path matched, by name: each `{name}`, and
 * `*`.
 */
export type AppRouteArgs = Readonly<Record<string, string>>;
