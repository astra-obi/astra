// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Proj: a Novant project, as Astra models it: its metadata, its
// block model entities (model/), and what is resolved from them,
// such as a source's points. Both the server and the browser run
// this file.
//

import type { Asset, Entity, Point, Source, SourceMap, Space, Zone } from "./model.ts";

//////////////////////////////////////////////////////////////////////////
// Proj
//////////////////////////////////////////////////////////////////////////

/**
 * A Novant project: its metadata, such as its name and time
 * zone, and its block model, Novant's model of a building.
 *
 * The block model is four kinds of entity: zones (how spaces are
 * controlled), spaces (where things are), assets (the
 * equipment), and sources (the devices and services providing
 * points). Each kind has a method for one, by id, and one for
 * all: `asset(id)` and `assets()`. Entities refer to each other
 * by id, such as a space's `parentSpaceId`: `space(id)` finds
 * it, and `entity(id)` finds one of any kind.
 *
 * A source's points are not a list of their own: `points()`
 * resolves them from the source's `SourceMap`. Their values are
 * not here at all: they change, so they are read as needed.
 *
 * The server makes a `Proj` from what the dx reads, and sends it
 * to the browser as JSON; the browser makes a `Proj` from the
 * JSON. Treat it as read-only: what it returns is shared, by
 * every caller.
 */
export class Proj {
  //
  // project metadata
  //

  /** Id, Novant's: 12345. */
  readonly id: number;

  /** Display name: "ACME Labs". */
  readonly name: string;

  /** Gross floor area; undefined if not set. */
  readonly area?: number;

  /** Where it is: "Richmond, VA". */
  readonly city: string;

  /**
   * Time zone, by its IANA name less the region: "New_York" for
   * "America/New_York".
   */
  readonly tz: string;

  /**
   * Currency, as its ISO 4217 code: "USD". Every "currency" prop
   * is in it, as a whole number of its minor unit: for USD,
   * cents, so 2500 is $25.00.
   */
  readonly currency: string;

  //
  // project block model
  //

  /** Its zones. */
  readonly #zones: ById<Zone>;

  /** Its spaces. */
  readonly #spaces: ById<Space>;

  /** Its assets. */
  readonly #assets: ById<Asset>;

  /** Its sources. */
  readonly #sources: ById<Source>;

  /** Its source maps. */
  readonly #sourceMaps: ById<SourceMap>;

  /** Each source's points, by source id, once resolved. */
  readonly #points = new Map<string, Point[]>();

  /**
   * Ctor, from the project's fields: as the dx reads them, or as
   * the JSON the server sends. The lists are taken as they are:
   * not copied, or checked.
   */
  constructor(fields: ProjFields) {
    this.id = fields.id;
    this.name = fields.name;
    this.area = fields.area;
    this.city = fields.city;
    this.tz = fields.tz;
    this.currency = fields.currency;
    this.#zones = new ById(fields.zones);
    this.#spaces = new ById(fields.spaces);
    this.#assets = new ById(fields.assets);
    this.#sources = new ById(fields.sources);
    this.#sourceMaps = new ById(fields.sourceMaps);
  }

  /** Return zone `id`, or undefined if there is none. */
  zone(id: string): Zone | undefined {
    return this.#zones.get(id);
  }

  /**
   * Return its zones: operational groupings, such as HVAC and
   * lighting.
   */
  zones(): readonly Zone[] {
    return this.#zones.list;
  }

  /** Return space `id`, or undefined if there is none. */
  space(id: string): Space | undefined {
    return this.#spaces.get(id);
  }

  /**
   * Return its spaces: the physical layout, such as buildings,
   * floors, and rooms.
   */
  spaces(): readonly Space[] {
    return this.#spaces.list;
  }

  /** Return asset `id`, or undefined if there is none. */
  asset(id: string): Asset | undefined {
    return this.#assets.get(id);
  }

  /**
   * Return its assets: the equipment, such as AHUs, VAVs, and
   * meters.
   */
  assets(): readonly Asset[] {
    return this.#assets.list;
  }

  /** Return source `id`, or undefined if there is none. */
  source(id: string): Source | undefined {
    return this.#sources.get(id);
  }

  /**
   * Return its sources: the devices and services providing
   * points.
   */
  sources(): readonly Source[] {
    return this.#sources.list;
  }

  /**
   * Return entity `id`, of any kind: "a.1" is an asset, "z.1" a
   * zone. Undefined if there is none.
   */
  entity(id: string): Entity | undefined {
    return this.zone(id) ?? this.space(id) ?? this.asset(id) ?? this.source(id);
  }

  /** Return source map `id`, or undefined if there is none. */
  sourceMap(id: string): SourceMap | undefined {
    return this.#sourceMaps.get(id);
  }

  /**
   * Return its source maps: templates of points, each shared by
   * the sources bound to it. `points()` resolves a source's
   * points from its map.
   */
  sourceMaps(): readonly SourceMap[] {
    return this.#sourceMaps.list;
  }

  /**
   * Return source `sourceId`'s points: its source map's, each
   * with the source's id before the map point's, so map point 2
   * is "s.7.2" on source "s.7". Resolved on the first ask, then
   * cached, so each ask returns the same array. None for a
   * source that is unbound, or not in the project.
   */
  points(sourceId: string): readonly Point[] {
    let points = this.#points.get(sourceId);
    if (points === undefined) {
      const source = this.source(sourceId);
      const map = source?.sourceMapId === undefined ? undefined : this.sourceMap(source.sourceMapId);
      points = source === undefined || map === undefined
        ? []
        : map.points.map((p) => ({ ...p, id: `${source.id}.${p.id}` }));
      this.#points.set(sourceId, points);
    }
    return points;
  }

  /**
   * @nodoc Return its fields, which `JSON.stringify` writes: a
   * `Proj` made from them is the same.
   */
  toJSON(): ProjFields {
    return {
      id: this.id,
      name: this.name,
      area: this.area,
      city: this.city,
      tz: this.tz,
      currency: this.currency,
      zones: this.#zones.list,
      spaces: this.#spaces.list,
      assets: this.#assets.list,
      sources: this.#sources.list,
      sourceMaps: this.#sourceMaps.list,
    };
  }
}

//////////////////////////////////////////////////////////////////////////
// ById
//////////////////////////////////////////////////////////////////////////

/** A list of things with ids, and each by its id. */
class ById<T extends { id: string }> {
  /** The list, in its order. */
  readonly list: readonly T[];

  /** Each, by its id. */
  readonly #byId: Map<string, T>;

  /** Ctor, from the list, taken as it is. */
  constructor(list: readonly T[]) {
    this.list = list;
    this.#byId = new Map(list.map((x) => [x.id, x]));
  }

  /** Return the one with `id`, or undefined if none. */
  get(id: string): T | undefined {
    return this.#byId.get(id);
  }
}

//////////////////////////////////////////////////////////////////////////
// ProjFields
//////////////////////////////////////////////////////////////////////////

/**
 * What a `Proj` is made from, and what its JSON is: its
 * metadata, and its block model, as lists. Not exported: only
 * `Proj` reads and writes it.
 */
interface ProjFields extends Pick<Proj, "id" | "name" | "area" | "city" | "tz" | "currency"> {
  /** Its zones, in Novant's order. */
  zones: readonly Zone[];

  /** Its spaces, in Novant's order. */
  spaces: readonly Space[];

  /** Its assets, in Novant's order. */
  assets: readonly Asset[];

  /** Its sources, in Novant's order. */
  sources: readonly Source[];

  /** Its source maps, in Novant's order. */
  sourceMaps: readonly SourceMap[];
}
