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
   * Path for route, relative to its mount.
   *
   *     /status => /data/proj/{proj}/ext/{id}/status
   *     /commit => /action/proj/{proj}/ext/{id}/status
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
