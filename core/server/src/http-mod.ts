// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra HTTP mod: services requests, by default through routes
//

import type { HttpRoute, HttpRouteArgs } from "./http-route.ts";

/**
 * Base class for a mod: something that services HTTP requests. The contract is
 * `service`; by default it routes each request to the first of `routes` whose
 * path and method fit. A subclass gives its routes to the constructor, and can
 * override `service` to do more (or something else) around them.
 */
export class HttpMod {
  readonly #routes: CompiledHttpRoute[];

  constructor(routes: HttpRoute[] = []) {
    this.#routes = routes.map(compileRoute);
  }

  /**
   * Service `req`. By default: call the matching route's handler. A path no
   * route has is a 404; a path with no route for the method is a 405. GET
   * routes answer HEAD too.
   */
  async service(req: Request): Promise<Response> {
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

/** A route ready to match against a request's path segments. */
interface CompiledHttpRoute extends HttpRoute {
  /** The `{name}` args if `segs` fit this route's path, else undefined. */
  match(segs: string[]): HttpRouteArgs | undefined;
}

/** Compile `route` for matching; throws if its path is malformed. */
function compileRoute(route: HttpRoute): CompiledHttpRoute {
  const pattern = splitPath(route.path);
  if (pattern === undefined) {
    throw new Error(`bad route path: ${route.path}`);
  }
  const isArg = (p: string) => p.startsWith("{") && p.endsWith("}");
  const starIndex = pattern.indexOf("*");
  if (starIndex !== -1 && starIndex !== pattern.length - 1) {
    throw new Error(`bad route path: * must be last: ${route.path}`);
  }
  const hasStar = starIndex !== -1;
  const fixed = hasStar ? pattern.slice(0, -1) : pattern;

  const match = (segs: string[]): HttpRouteArgs | undefined => {
    if (hasStar ? segs.length <= fixed.length : segs.length !== fixed.length) {
      return undefined;
    }
    const args: Record<string, string> = {};
    if (hasStar) {
      args["*"] = segs.slice(fixed.length).join("/");
    }
    for (let i = 0; i < fixed.length; i++) {
      const p = fixed[i];
      if (isArg(p)) {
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
