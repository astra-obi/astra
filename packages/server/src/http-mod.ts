// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra HTTP mod: matches requests to routes
//

import type { Handler } from "./httpd.ts";

/** One route: a method, a path pattern, and its handler. */
export interface Route {
  method: "GET" | "POST";

  /** The path, where a `{name}` segment matches any one segment: "/data/x/{id}". */
  path: string;

  handler: RouteHandler;
}

/** Handles a request matched to a route; `args` holds its path's `{name}` segments. */
export type RouteHandler = (req: Request, args: RouteArgs) => Response | Promise<Response>;

export type RouteArgs = Readonly<Record<string, string>>;

/**
 * Matches each request to the first route whose path and method fit, and calls
 * its handler. A path no route has is a 404; a path with no route for the
 * method is a 405. GET routes answer HEAD too.
 */
export class HttpMod {
  readonly #routes: CompiledRoute[];

  constructor(routes: Route[]) {
    this.#routes = routes.map(compile);
  }

  /** The handler to serve. */
  readonly handler: Handler = (req) => this.#service(req);

  #service(req: Request): Response | Promise<Response> {
    const segs = splitPath(new URL(req.url).pathname);
    if (segs === undefined) {
      return text(400, "Bad request");
    }
    const method = req.method === "HEAD" ? "GET" : req.method;
    const allowed = new Set<string>();
    for (const route of this.#routes) {
      const args = route.match(segs);
      if (args === undefined) {
        continue;
      }
      if (route.method === method) {
        return route.handler(req, args);
      }
      allowed.add(route.method);
    }
    if (allowed.size === 0) {
      return text(404, "Not found");
    }
    if (allowed.has("GET")) {
      allowed.add("HEAD");
    }
    const res = text(405, "Method not allowed");
    res.headers.set("allow", [...allowed].join(", "));
    return res;
  }
}

interface CompiledRoute extends Route {
  /** The `{name}` args if `segs` fit this route's path, else undefined. */
  match(segs: string[]): RouteArgs | undefined;
}

function compile(route: Route): CompiledRoute {
  const pattern = splitPath(route.path);
  if (pattern === undefined) {
    throw new Error(`bad route path: ${route.path}`);
  }
  const match = (segs: string[]): RouteArgs | undefined => {
    if (segs.length !== pattern.length) {
      return undefined;
    }
    const args: Record<string, string> = {};
    for (let i = 0; i < pattern.length; i++) {
      const p = pattern[i];
      if (p.startsWith("{") && p.endsWith("}")) {
        args[p.slice(1, -1)] = segs[i];
      } else if (p !== segs[i]) {
        return undefined;
      }
    }
    return args;
  };
  return { ...route, match };
}

/** A path's decoded segments ("/" is none), or undefined if it will not decode. */
function splitPath(path: string): string[] | undefined {
  try {
    return path.split("/").filter((s) => s !== "").map(decodeURIComponent);
  } catch {
    return undefined;
  }
}

function text(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
