// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { RouteAccess } from "./access.ts";
import type { ExtServerContext } from "./ext-server-context.ts";
import type { HttpRouteArgs } from "./http-route.ts";

//////////////////////////////////////////////////////////////////////////
// ExtRoute
//////////////////////////////////////////////////////////////////////////

/**
 * Server side HTTP route for an extension: data and actions,
 * never pages. Astra mounts ext routes under the project:
 *  - `GET` routes mount under `/data/proj/{proj}/ext/{id}`,
 *  - `POST` routes mount under `/action/proj/{proj}/ext/{id}`.
 *
 * An ext's UI pages are client side app routes
 * (See {@link client/AppRoute}), under `/proj/{proj}/app/{id}`.
 */
export interface ExtRoute {

  /** Method for this route. */
  method: "GET" | "POST";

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
  handler: ExtRouteHandler;
}

//////////////////////////////////////////////////////////////////////////
// ExtRouteHandler
//////////////////////////////////////////////////////////////////////////

/**
 * Handler for an ext route.
 */
export type ExtRouteHandler = (
  req: Request,
  args: HttpRouteArgs,
  cx: ExtServerContext,
) => Response | Promise<Response>;
