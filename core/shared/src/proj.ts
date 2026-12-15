// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra proj: a Novant project as Astra models it, as plain data: its
// metadata, and its block model entities (model/). The server builds it from
// the dx; the browser gets it as JSON.
//

import type { Asset, Source, SourceMap, Space, Zone } from "./model.ts";

/** A Novant project, as Astra models it. */
export interface Proj {
  //
  // project metadata
  //

  /** Project id (ex: 12345). */
  id: number;

  /** Display name of project (ex: "ACME Labs"). */
  name: string;

  /** Gross floor area of projet, or `null` if unknown. */
  area?: number;

  /** Location of project (ex: "Richmond, VA"). */
  city: string;

  /** Time zone of project (ex: "New_York"). */
  tz: string;

  /**
   * The ISO 4217 code of the project's currency, such as "USD": the currency
   * of every "currency" prop, whose values are whole numbers of its minor
   * unit (cents).
   */
  currency: string;

  //
  // project block model
  //

  /** Its zones: operational groupings, such as HVAC or lighting. */
  zones: Zone[];

  /** Its spaces: the physical layout, such as buildings, floors, and rooms. */
  spaces: Space[];

  /** Its assets: the equipment, such as AHUs, VAVs, and meters. */
  assets: Asset[];

  /** Its sources: the devices and services providing points. */
  sources: Source[];

  /**
   * Its source maps: the templates of points its bound sources
   * have, so every source's points are known (see SourceMap).
   */
  sourceMaps: SourceMap[];
}
