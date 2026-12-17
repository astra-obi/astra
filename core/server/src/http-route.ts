// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// HttpRoute
//

import type { RouteAccess } from "./access.ts";

/**
 * HttpRoute manages how requests are serviced from clients.
 */
export interface HttpRoute {

  /** Method for this route. */
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

  /**
   * Path for route, where a `{name}` segment matches any one segment:
   * "/data/x/{id}". A last segment of `*` matches the one or more segments
   * left, given to the handler joined by "/" as `args["*"]`: "/static/*".
   */
  path: string;

  /**
   * Who may call this route (see spec/access.md): "public" for anyone, a
   * level on the route's app, or "admin". Required: every route states its
   * access on purpose.
   */
  access: RouteAccess;

  /**
   * The app this route belongs to, which its access is checked against: set
   * where an app's routes are mounted, never by the app. Undefined for core
   * routes, which are checked against the user's default level.
   */
  app?: string;

  /**
   * Whether this route is an HTML page, opened by a browser. A page refused
   * is answered for a person: signed out, a redirect to sign in; without
   * access, a page saying so. Other routes answer a bare 401 or 403.
   */
  page?: boolean;

  /** Handler for this route. */
  handler: HttpRouteHandler;
}

/** Router handler to manage a service request. */
export type HttpRouteHandler = (

  /** Request instance for a given service call.  */
  req: Request,

  /** Argument for a given service call. */
  args: HttpRouteArgs,

) => Response | Promise<Response>;

export type HttpRouteArgs = Readonly<Record<string, string>>;
