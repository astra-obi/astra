// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { AppServer } from "@astra-obi/server/app-server";
import type { AppServerContext } from "@astra-obi/server/app-server-context";
import type { AppServerRoute } from "@astra-obi/server/app-server-route";
import type { Proj } from "@astra-obi/shared/proj";
import { type Room, roomsOf } from "../client/comfort.ts";
import { RollupCache, type RollupCacheOptions } from "./rollup-cache.ts";

//////////////////////////////////////////////////////////////////////////
// ComfortServer
//////////////////////////////////////////////////////////////////////////

/**
 * The Comfort app's server side: how comfortable rooms have
 * been, worked out from their trends, and kept for each project
 * (see RollupCache).
 *
 *     GET /app/comfort/proj/{proj}/rollup?space={id}
 *
 * answers with the Rollup of the rooms in space `id`, or of
 * every room without it.
 */
export default class ComfortServer extends AppServer {
  override routes(): AppServerRoute[] {
    return [
      { method: "GET", path: "/rollup", access: "read", handler: (req, args, cx) => this.#rollup(req, cx) },
    ];
  }

  /** @nodoc Options of each project's cache, for tests. */
  cacheOpts: RollupCacheOptions = {};

  /**
   * Answer with the rollup of the rooms in the space the query's
   * `space` names, or of every room: 404 if there is no such
   * space; 503 if the trends can't be read.
   */
  async #rollup(req: Request, cx: AppServerContext): Promise<Response> {
    const proj = await cx.proj();
    const rooms = roomsIn(proj, new URL(req.url).searchParams.get("space") ?? undefined);
    if (rooms === undefined) {
      return Response.json({ error: "no-such-space" }, { status: 404 });
    }
    let cache = this.#caches.get(proj.meta.id);
    if (cache === undefined) {
      cache = new RollupCache(this.log, this.cacheOpts);
      this.#caches.set(proj.meta.id, cache);
    }
    try {
      return Response.json(await cache.rollup(proj, rooms, (query) => cx.trends(query)));
    } catch {
      return Response.json({ error: "unavailable" }, { status: 503 });
    }
  }

  /** Each project's cache, by its id. */
  readonly #caches = new Map<number, RollupCache>();
}

/**
 * Return the rooms of `proj` in space `id`: the room itself, if
 * it is one; every room if no `id`; `undefined` if there is no
 * such space.
 */
function roomsIn(proj: Proj, id: string | undefined): Room[] | undefined {
  if (id === undefined) {
    return roomsOf(proj);
  }
  if (proj.space(id) === undefined) {
    return undefined;
  }
  const room = roomsOf(proj).find((r) => r.space.id === id);
  return room === undefined ? roomsOf(proj, id) : [room];
}
