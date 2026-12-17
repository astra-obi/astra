// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra HTTP mod: services requests, by default through routes
//

import { allows, isRouteAccess, routeAccesses } from "./access.ts";
import type { HttpRoute, HttpRouteArgs } from "./http-route.ts";
import type { User } from "./user.ts";

/** Return the user a request is signed in as, or undefined if none. */
export type CurrentUser = (req: Request) => Promise<User | undefined>;

/** Return the response refusing a page: `status` 401 (signed out) or 403 (no access). */
export type RefusedPage = (req: Request, status: 401 | 403) => Response | Promise<Response>;

/**
 * Base class for a mod: something that services HTTP requests. The contract is
 * `service`; by default it routes each request to the first of `routes` whose
 * path and method fit. A subclass gives its routes to the constructor, and can
 * override `service` to do more (or something else) around them.
 *
 * Before a route's handler runs, the mod checks the route's access against
 * the user `currentUser` finds: 401 if not signed in, 403 if not allowed.
 * Without `currentUser`, no one is signed in, so only public routes answer.
 * A page route refused is answered by `refusedPage`, if given.
 * A request other than GET or HEAD from another site's page is refused
 * with 403, whatever its route.
 */
export class HttpMod {
  readonly #routes: CompiledHttpRoute[];
  readonly #currentUser: CurrentUser | undefined;
  readonly #refusedPage: RefusedPage | undefined;

  constructor(routes: HttpRoute[] = [], opts: { currentUser?: CurrentUser; refusedPage?: RefusedPage } = {}) {
    this.#routes = routes.map(compileRoute);
    this.#currentUser = opts.currentUser;
    this.#refusedPage = opts.refusedPage;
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
    if (req.method !== "GET" && req.method !== "HEAD" && !isSameOrigin(req)) {
      return text(403, "Forbidden");
    }
    const method = req.method === "HEAD" ? "GET" : req.method;
    const allowed = new Set<string>();
    for (const route of this.#routes) {
      const args = route.match(segs);
      if (args === undefined) {
        continue;
      }
      if (route.method === method) {
        return (await this.#refuse(req, route)) ?? route.handler(req, args);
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

  /** Return the response refusing `req` for `route`: 401 or 403; undefined if allowed. */
  async #refuse(req: Request, route: HttpRoute): Promise<Response | undefined> {
    if (route.access === "public") {
      return undefined;
    }
    const user = await this.#currentUser?.(req);
    const status = user === undefined ? 401 : allows(user, route.app, route.access) ? undefined : 403;
    if (status === undefined) {
      return undefined;
    }
    if (route.page && this.#refusedPage !== undefined) {
      return this.#refusedPage(req, status);
    }
    return text(status, status === 401 ? "Unauthorized" : "Forbidden");
  }
}

/** A route ready to match against a request's path segments. */
interface CompiledHttpRoute extends HttpRoute {
  /** The `{name}` args if `segs` fit this route's path, else undefined. */
  match(segs: string[]): HttpRouteArgs | undefined;
}

/** Compile `route` for matching; throws if its path is malformed. */
function compileRoute(route: HttpRoute): CompiledHttpRoute {
  if (!isRouteAccess(route.access)) {
    throw new Error(`route ${route.path}: access must be one of ${routeAccesses.join(", ")}`);
  }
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

/**
 * Return whether `req` came from Astra's own pages: true if its Origin's host
 * is the request's Host, or it has no Origin (a script, not a browser page).
 */
function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin === null) {
    return true;
  }
  try {
    return new URL(origin).host === (req.headers.get("host") ?? new URL(req.url).host);
  } catch {
    return false;
  }
}

function text(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
