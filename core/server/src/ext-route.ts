// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { RouteAccess } from "./access.ts";
import type { ExtServerContext } from "./ext-server-context.ts";
import type { HttpRouteArgs } from "./http-route.ts";

//////////////////////////////////////////////////////////////////////////
// ExtRoute
//////////////////////////////////////////////////////////////////////////

/**
 * A route of an ext's server side. Astra mounts it under the
 * project: a `GET` route under `/data/proj/{proj}/ext/{id}`,
 * a `POST` route under `/action/proj/{proj}/ext/{id}`.
 */
export interface ExtRoute {

  /** Method for this route. */
  method: "GET" | "POST";

  /**
   * Path for route, relative to the ext: "/status". A `{name}`
   * segment matches any one segment; a last segment of `*`
   * matches the one or more segments left, given to the handler
   * joined by "/" as `args["*"]`.
   */
  path: string;

  /**
   * Who may call this route, on this ext's app (see
   * spec/access.md). Astra checks it before the handler runs.
   */
  access: RouteAccess;

  /** Handler for this route. */
  handler: ExtRouteHandler;
}

//////////////////////////////////////////////////////////////////////////
// ExtRouteHandler
//////////////////////////////////////////////////////////////////////////

/**
 * Handler for an ext's route: given the request, what its path
 * matched, and the request's context.
 */
export type ExtRouteHandler = (
  req: Request,
  args: HttpRouteArgs,
  cx: ExtServerContext,
) => Response | Promise<Response>;
