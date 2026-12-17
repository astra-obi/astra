// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppPageClass } from "./app-page.ts";

//////////////////////////////////////////////////////////////////////////
// AppRoute
//////////////////////////////////////////////////////////////////////////

/*
 * Client side HTTP routes for an extension app. App routes
 * are mounted under the current project:
 *
 *     /foo     => /proj/{proj_id}/app/{app_id}/foo
 *     /foo/bar => /proj/{proj_id}/app/{app_id}/foo/bar
 *
 * See {@link ExtServerRoute} for server side routes
 */
export interface AppRoute {
  /**
   * Path for route, relative to its mount.
   *
   *     /foo       => /proj/{proj_id}/app/{app_id}/foo
   *     /foo/{key} => /proj/{proj_id}/app/{app_id}/foo/{key}
   *
   * See {@link AppRouteArgs}
   */
  readonly path: string;

  /**
   * Page rendered for this route.
   */
  readonly page: AppPageClass;
}

//////////////////////////////////////////////////////////////////////////
// AppRouteArgs
//////////////////////////////////////////////////////////////////////////

/**
 * The values matched by a {@link AppRoute}.
 *
 * ```
 * route: /assets/{id}/points/{point}
 *
 *   /assets/a.3/points/s.1.2  =>  { id: "a.3", point: "s.1.2" }
 *   /assets/a.3/points        =>  no match: missing {point}
 *
 * route: /guides/*
 *
 *   /guides/setup             =>  { "*": "setup" }
 *   /guides/ahu/startup       =>  { "*": "ahu/startup" }
 *   /guides                   =>  no match: * needs a segment
 * ```
 */
export type AppRouteArgs = Readonly<Record<string, string>>;
