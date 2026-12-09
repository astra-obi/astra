// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// HttpRoute
//

/**
 * HttpRoute manages how requests are serviced from clients.
 */
export interface HttpRoute {

  /** Method for this route. */
  method: "GET" | "POST";

  /**
   * Path for route, where a `{name}` segment matches any one segment:
   * "/data/x/{id}". A last segment of `*` matches the one or more segments
   * left, given to the handler joined by "/" as `args["*"]`: "/static/*".
   */
  path: string;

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
