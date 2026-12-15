// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra proj: a Novant project as Astra models it: its metadata,
// and its block model entities (model/); and what is resolved
// from them, such as a source's points. The server builds it
// from the dx, and sends it as JSON, which has only its fields;
// the browser makes a Proj from the JSON. Both sides run this
// file.
//

import type { Asset, Point, Source, SourceMap, Space, Zone } from "./model.ts";

/** A Novant project, as Astra models it. */
export class Proj {
  //
  // project metadata
  //

  /** Project id (ex: 12345). */
  declare readonly id: number;

  /** Display name of project (ex: "ACME Labs"). */
  declare readonly name: string;

  /** Gross floor area of projet, or `null` if unknown. */
  declare readonly area?: number;

  /** Location of project (ex: "Richmond, VA"). */
  declare readonly city: string;

  /** Time zone of project (ex: "New_York"). */
  declare readonly tz: string;

  /**
   * The ISO 4217 code of the project's currency, such as "USD": the currency
   * of every "currency" prop, whose values are whole numbers of its minor
   * unit (cents).
   */
  declare readonly currency: string;

  //
  // project block model
  //

  /** Its zones: operational groupings, such as HVAC or lighting. */
  declare readonly zones: Zone[];

  /** Its spaces: the physical layout, such as buildings, floors, and rooms. */
  declare readonly spaces: Space[];

  /** Its assets: the equipment, such as AHUs, VAVs, and meters. */
  declare readonly assets: Asset[];

  /** Its sources: the devices and services providing points. */
  declare readonly sources: Source[];

  /**
   * Its source maps: the templates of points its bound sources
   * have, so every source's points are known (see SourceMap).
   */
  declare readonly sourceMaps: SourceMap[];

  //
  // resolved
  //

  /** Each source's points, by source id, resolved on first ask. */
  readonly #points = new Map<string, Point[]>();

  /**
   * Ctor, from the project's fields: as the dx reads them, or as
   * the JSON the server sends.
   */
  constructor(fields: Omit<Proj, "points">) {
    Object.assign(this, fields);
  }

  /**
   * Return source `sourceId`'s points: its source map's, each
   * with the source's id before the map point's, so map point 2
   * is s.7.2 on source s.7. Resolved on the first ask, then
   * cached. None for a source that is unbound, or not in the
   * project.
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
