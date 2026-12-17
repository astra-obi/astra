// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { RouteAccess } from "./access.ts";
import type { ExtServerContext } from "./ext-server-context.ts";

//////////////////////////////////////////////////////////////////////////
// ExtServerRoute
//////////////////////////////////////////////////////////////////////////

/**
 * Server side HTTP route for an extension: data and actions,
 * never pages. Astra mounts ext routes under the project:
 *  - data routes mount under `/data/proj/{proj}/ext/{id}`,
 *  - action routes mount under `/action/proj/{proj}/ext/{id}`.
 *
 * An ext's UI pages are client side app routes
 * (See {@link client/AppRoute}), under `/proj/{proj}/app/{id}`.
 */
export interface ExtServerRoute {

  /**
   * Kind of route:
   *  - "data": a `GET` that reads, and never changes anything
   *  - "action": a `POST` that changes something
   */
  kind: "data" | "action";

  /**
   * Path for route, relative to its mount:
   *  - "/status" matches only "/status"
   *  - "/notes/{id}" matches "/notes/7", with `args.id` "7"
   *  - "/files/*" matches "/files/a/b", with `args["*"]` "a/b"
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
 * The values a route's path matched, by name: each `{name}`, and
 * `*`.
 */
export type ExtServerRouteArgs = Readonly<Record<string, string>>;
