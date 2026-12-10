// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra proj: a Novant project as Astra models it, as plain data. The server
// builds it from the dx; the browser gets it as JSON.
//
// The block model's fields use Novant's names, in camelCase: parent_space_id
// is parentSpaceId. Every id is Novant's scoped id: "z.1", "sp.1", "a.1", "s.1".
//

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
}

/** A zone: an operational grouping, such as HVAC or lighting. */
export interface Zone {
  id: string;
  name: string;
  type: string;
  parentZoneId?: string;
  feedsSpaceIds: string[];
  fedByAssetIds: string[];
}

/** A space: part of the physical layout, such as a building, floor, or room. */
export interface Space {
  id: string;
  name: string;
  type: string;
  parentSpaceId?: string;
  parentZoneIds: string[];
  containsAssetIds: string[];
  fedByAssetIds: string[];
  props: Props;
}

/** An asset: a piece of equipment, such as an AHU, VAV, or meter. */
export interface Asset {
  id: string;
  name: string;
  type: string;
  parentSpaceId?: string;
  parentZoneIds: string[];
  fedByAssetIds: string[];
  sourceIds: string[];
  props: Props;
}

/** A source: a device or service providing points. */
export interface Source {
  id: string;
  name: string;
  type: string;
  addr: string;
  enabled: boolean;
  parentAssetId?: string;
}

/**
 * The props set on a space or asset, by prop id, as Novant sends them. How
 * to read a value is up to its PropDef's type (see type-defs.ts): "text" is a
 * string; "number" a number, as a string ("12"); "quantity" a number and
 * unit, as a string ("1200 ft²"); "date" an ISO date ("2024-03-09");
 * "currency" a whole number of the project's currency's minor unit (cents);
 * and "duration" an ISO 8601 duration ("P15Y").
 */
export type Props = Record<string, string | number | boolean>;
