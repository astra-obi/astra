// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppContext } from "./app-context.ts";
import type { Page } from "./page.ts";

//////////////////////////////////////////////////////////////////////////
// AppRoute
//////////////////////////////////////////////////////////////////////////

/**
 * Client side route for an app: a path, and the page it
 * shows. Astra mounts app client routes under
 * `/proj/{proj}/app/{id}`.
 *
 * See {@link server/AppServerRoute} for server side routes.
 */
export interface AppRoute {
  /**
   * Path for route, relative to its mount.
   *
   *     /foo       => /proj/{proj}/app/{id}/foo
   *     /foo/{key} => /proj/{proj}/app/{id}/foo/{key}
   *
   * See {@link AppRouteArgs}
   */
  readonly path: string;

  /**
   * Page rendered for this route.
   */
  readonly page: new (cx: AppContext, args: AppRouteArgs) => Page;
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
