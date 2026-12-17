// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { RouteAccess } from "./access.ts";
import type { ExtServerContext } from "./ext-server-context.ts";

//////////////////////////////////////////////////////////////////////////
// ExtServerRoute
//////////////////////////////////////////////////////////////////////////

/**
 * Server side HTTP route for an extension, never a page. Astra
 * mounts ext routes under `/ext/{id}/proj/{proj}`.
 *
 * An ext's UI pages are client side app routes
 * (See {@link client/AppRoute}), under `/proj/{proj}/app/{id}`.
 */
export interface ExtServerRoute {

  /**
   * HTTP method for this route.
   */
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

  /**
   * Path for route, relative to its mount.
   *
   *     /foo       => /ext/{id}/proj/{proj}/foo
   *     /foo/{key} => /ext/{id}/proj/{proj}/foo/{bar}
   *
   * See {@link ExtServerRouteArgs}
   */
  path: string;

  /** Required access level to reach this route. */
  access: RouteAccess;

  /** Handler for this route. */
  handler: ExtServerRouteHandler;
}

//////////////////////////////////////////////////////////////////////////
// ExtServerRouteHandler
//////////////////////////////////////////////////////////////////////////

/**
 * Handler for an ext route.
 */
export type ExtServerRouteHandler = (
  req: Request,
  args: ExtServerRouteArgs,
  cx: ExtServerContext,
) => Response | Promise<Response>;

//////////////////////////////////////////////////////////////////////////
// ExtServerRouteArgs
//////////////////////////////////////////////////////////////////////////

/**
 * The values matched by a {@link ExtServerRoute}.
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
export type ExtServerRouteArgs = Readonly<Record<string, string>>;
