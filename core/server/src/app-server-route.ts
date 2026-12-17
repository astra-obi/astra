// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { RouteAccess } from "./access.ts";
import type { AppServerContext } from "./app-server-context.ts";

//////////////////////////////////////////////////////////////////////////
// AppServerRoute
//////////////////////////////////////////////////////////////////////////

/**
 * Server side HTTP route for an app, never a page. Astra
 * mounts app routes under `/app/{id}/proj/{proj}`.
 *
 * See {@link client/AppRoute} for UI page routes.
 */
export interface AppServerRoute {

  /**
   * HTTP method for this route.
   */
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

  /**
   * Path for route, relative to its mount.
   *
   *     /foo       => /app/{id}/proj/{proj}/foo
   *     /foo/{key} => /app/{id}/proj/{proj}/foo/{key}
   *
   * See {@link AppServerRouteArgs}
   */
  path: string;

  /** Required access level to reach this route. */
  access: RouteAccess;

  /** Handler for this route. */
  handler: AppServerRouteHandler;
}

//////////////////////////////////////////////////////////////////////////
// AppServerRouteHandler
//////////////////////////////////////////////////////////////////////////

/**
 * Handler for an app's server route.
 */
export type AppServerRouteHandler = (
  req: Request,
  args: AppServerRouteArgs,
  cx: AppServerContext,
) => Response | Promise<Response>;

//////////////////////////////////////////////////////////////////////////
// AppServerRouteArgs
//////////////////////////////////////////////////////////////////////////

/**
 * The values matched by a {@link AppServerRoute}.
 *
 * ```
 * route: /update/{id}/field/{name}
 *
 *   /update/3/field/addr    =>  { id: "3", name: "addr" }
 *   /update/3/field         =>  no match: missing {name}
 *
 * route: /notes/{id}/files/*
 *
 *   /notes/7/files/a.txt    =>  { id: "7", "*": "a.txt" }
 *   /notes/7/files/a/b.txt  =>  { id: "7", "*": "a/b.txt" }
 *   /notes/7/files          =>  no match: * needs a segment
 * ```
 */
export type AppServerRouteArgs = Readonly<Record<string, string>>;
