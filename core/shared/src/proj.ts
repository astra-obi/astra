// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Proj: a Novant project, as Astra models it: its metadata, its
// block model entities (model/), and what is resolved from them,
// such as a source's points. Both the server and the browser run
// this file.
//

import type { Asset, Point, Source, SourceMap, Space, Zone } from "./model.ts";

/**
 * A Novant project: its metadata, such as its name and time
 * zone, and its block model, Novant's model of a building.
 *
 * The block model is four kinds of entity, each a list here:
 * `zones` (how spaces are controlled), `spaces` (where things
 * are), `assets` (the equipment), and `sources` (the devices and
 * services providing points). Entities refer to each other by
 * id, such as a space's `parentSpaceId`: find one by its id in
 * its list.
 *
 * A source's points are not a list of their own: `points()`
 * resolves them from the source's `SourceMap`. Their values are
 * not here at all: they change, so they are read as needed.
 *
 * The server makes a `Proj` from what the dx reads, and sends it
 * to the browser as JSON, which has only its fields; the browser
 * makes a `Proj` from the JSON. Treat it as read-only: its
 * fields are readonly, and `points()` caches what it resolves.
 */
export class Proj {
  //
  // project metadata
  //

  /** Id, Novant's: 12345. */
  declare readonly id: number;

  /** Display name: "ACME Labs". */
  declare readonly name: string;

  /** Gross floor area; undefined if not set. */
  declare readonly area?: number;

  /** Where it is: "Richmond, VA". */
  declare readonly city: string;

  /**
   * Time zone, by its IANA name less the region: "New_York" for
   * "America/New_York".
   */
  declare readonly tz: string;

  /**
   * Currency, as its ISO 4217 code: "USD". Every "currency" prop
   * is in it, as a whole number of its minor unit: for USD,
   * cents, so 2500 is $25.00.
   */
  declare readonly currency: string;

  //
  // project block model
  //

  /** Its zones: operational groupings: HVAC, lighting. */
  declare readonly zones: Zone[];

  /**
   * Its spaces: the physical layout, such as buildings, floors,
   * and rooms.
   */
  declare readonly spaces: Space[];

  /** Its assets: the equipment, such as AHUs, VAVs, meters. */
  declare readonly assets: Asset[];

  /** Its sources: the devices and services providing points. */
  declare readonly sources: Source[];

  /**
   * Its source maps: templates of points, each shared by the
   * sources bound to it. `points()` resolves a source's points
   * from its map.
   */
  declare readonly sourceMaps: SourceMap[];

  //
  // resolved
  //

  /** Each source's points, by source id, once resolved. */
  readonly #points = new Map<string, Point[]>();

  /**
   * Ctor, from the project's fields: as the dx reads them, or as
   * the JSON the server sends. The fields are taken as they are:
   * not copied, or checked.
   */
  constructor(fields: Omit<Proj, "points">) {
    Object.assign(this, fields);
  }

  /**
   * Return source `sourceId`'s points: its source map's, each
   * with the source's id before the map point's, so map point 2
   * is "s.7.2" on source "s.7". Resolved on the first ask, then
   * cached, so each ask returns the same array: don't change it.
   * None for a source that is unbound, or not in the project.
   */
  points(sourceId: string): Point[] {
    let points = this.#points.get(sourceId);
    if (points === undefined) {
      const source = this.sources.find((s) => s.id === sourceId);
      const map = this.sourceMaps.find((m) => m.id === source?.sourceMapId);
      points = source === undefined || map === undefined
        ? []
        : map.points.map((p) => ({ ...p, id: `${source.id}.${p.id}` }));
      this.#points.set(sourceId, points);
    }
    return points;
  }
}
