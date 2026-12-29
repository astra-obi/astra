// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Entity, Point, ProjMeta, Source, SourceMap, Space, System, Zone } from "./model.ts";

//////////////////////////////////////////////////////////////////////////
// Proj
//////////////////////////////////////////////////////////////////////////

/**
 * A Novant project which models the semantic model of a building
 * or campus.
 */
export class Proj {

//////////////////////////////////////////////////////////////////////////
// Construction
//////////////////////////////////////////////////////////////////////////

  /**
   * @nodoc Construct a new project from given fields. This is
   * a framework constructor only called internally.
   */
  constructor(fields: ProjFields) {
    this.meta        = fields.meta;
    this.#zones      = Proj.#toMap(fields.zones);
    this.#spaces     = Proj.#toMap(fields.spaces);
    this.#systems    = Proj.#toMap(fields.systems);
    this.#assets     = Proj.#toMap(fields.assets);
    this.#sources    = Proj.#toMap(fields.sources);
    this.#sourceMaps = Proj.#toMap(fields.sourceMaps);
  }

  /**
   * Return `list` as a map by id, in its order. The list is not
   * kept: the map is the only store.
   */
  static #toMap<T extends { id: string }>(list: readonly T[]): Map<string, T> {
    const map = new Map<string, T>();
    for (const x of list) map.set(x.id, x);
    return map;
  }

//////////////////////////////////////////////////////////////////////////
// Meta
//////////////////////////////////////////////////////////////////////////

  /** Project meta data. */
  readonly meta: ProjMeta;

  /**
   * Return entity for given `id`, of any kind: "a.1" is an asset, "z.1" a
   * zone. Returns `undefined` if entity id is not found.
   */
  entity(id: string): Entity | undefined {
    return this.zone(id) ?? this.space(id) ?? this.system(id) ?? this.asset(id) ?? this.source(id);
  }

//////////////////////////////////////////////////////////////////////////
// Zones
//////////////////////////////////////////////////////////////////////////

  /** Return zone for given `id`, or `undefined` if not found. */
  zone(id: string): Zone | undefined {
    return this.#zones.get(id);
  }

  /** Return a new iterator for zones in this project. */
  zones(): IteratorObject<Zone> {
    return this.#zones.values();
  }

  /** Return the number of zones in this project. */
  zoneSize(): number {
    return this.#zones.size;
  }

//////////////////////////////////////////////////////////////////////////
// Spaces
//////////////////////////////////////////////////////////////////////////

  /** Return space for given `id`, or `undefined` if not found. */
  space(id: string): Space | undefined {
    return this.#spaces.get(id);
  }

  /** Return a new iterator for spaces in this project. */
  spaces(): IteratorObject<Space> {
    return this.#spaces.values();
  }

  /** Return the number of spaces in this project. */
  spaceSize(): number {
    return this.#spaces.size;
  }

//////////////////////////////////////////////////////////////////////////
// Systems
//////////////////////////////////////////////////////////////////////////

  /** Return system for given `id`, or `undefined` if not found. */
  system(id: string): System | undefined {
    return this.#systems.get(id);
  }

  /** Return a new iterator for systems in this project. */
  systems(): IteratorObject<System> {
    return this.#systems.values();
  }

  /** Return the number of systems in this project. */
  systemSize(): number {
    return this.#systems.size;
  }

//////////////////////////////////////////////////////////////////////////
// Assets
//////////////////////////////////////////////////////////////////////////

  /** Return asset for given `id`, or `undefined` if not found. */
  asset(id: string): Asset | undefined {
    return this.#assets.get(id);
  }

  /** Return a new iterator for assets in this project. */
  assets(): IteratorObject<Asset> {
    return this.#assets.values();
  }

  /** Return the number of assets in this project. */
  assetSize(): number {
    return this.#assets.size;
  }

//////////////////////////////////////////////////////////////////////////
// Sources
//////////////////////////////////////////////////////////////////////////

  /** Return source for given `id`, or `undefined` if not found. */
  source(id: string): Source | undefined {
    return this.#sources.get(id);
  }

  /** Return a new iterator for sources in this project. */
  sources(): IteratorObject<Source> {
    return this.#sources.values();
  }

  /** Return the number of sources in this project. */
  sourceSize(): number {
    return this.#sources.size;
  }

//////////////////////////////////////////////////////////////////////////
// Source Maps
//////////////////////////////////////////////////////////////////////////

  /** Return source map for given `id`, or `undefined` if not found. */
  sourceMap(id: string): SourceMap | undefined {
    return this.#sourceMaps.get(id);
  }

  /** Return a new iterator for source maps in this project. */
  sourceMaps(): IteratorObject<SourceMap> {
    return this.#sourceMaps.values();
  }

  /** Return the number of source maps. */
  sourceMapSize(): number {
    return this.#sourceMaps.size;
  }

//////////////////////////////////////////////////////////////////////////
// Points
//////////////////////////////////////////////////////////////////////////

  /**
   * Return resolved point list for a given `sourceId`; empty if
   * there is no such source, or it has no source map.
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

//////////////////////////////////////////////////////////////////////////
// Serialization
//////////////////////////////////////////////////////////////////////////

  /**
   * @nodoc Return its fields, which `JSON.stringify` writes: a
   * `Proj` made from them is the same.
   */
  toJSON(): ProjFields {
    return {
      meta: this.meta,
      zones: [...this.#zones.values()],
      spaces: [...this.#spaces.values()],
      systems: [...this.#systems.values()],
      assets: [...this.#assets.values()],
      sources: [...this.#sources.values()],
      sourceMaps: [...this.#sourceMaps.values()],
    };
  }

//////////////////////////////////////////////////////////////////////////
// Fields
//////////////////////////////////////////////////////////////////////////

  readonly #zones: Map<string, Zone>;
  readonly #spaces: Map<string, Space>;
  readonly #systems: Map<string, System>;
  readonly #assets: Map<string, Asset>;
  readonly #sources: Map<string, Source>;
  readonly #sourceMaps: Map<string, SourceMap>;

  // resolved cache map
  readonly #points = new Map<string, Point[]>();
}

//////////////////////////////////////////////////////////////////////////
// ProjFields
//////////////////////////////////////////////////////////////////////////

/**
 * What a `Proj` is made from, and what its JSON is: its
 * metadata, and its block model, as lists. Not exported: only
 * `Proj` reads and writes it.
 */
interface ProjFields {
  /** Its metadata. */
  meta: ProjMeta;

  /** Its zones, in Novant's order. */
  zones: readonly Zone[];

  /** Its spaces, in Novant's order. */
  spaces: readonly Space[];

  /** Its systems, in Novant's order. */
  systems: readonly System[];

  /** Its assets, in Novant's order. */
  assets: readonly Asset[];

  /** Its sources, in Novant's order. */
  sources: readonly Source[];

  /** Its source maps, in Novant's order. */
  sourceMaps: readonly SourceMap[];
}
