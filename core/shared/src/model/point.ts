// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Point, and its EnumState
//
// A source's points come from its source map (source-map.ts),
// which Proj has, so they are known with the project; their
// values are read as needed. Field names follow Novant's, in
// camelCase.
//

//////////////////////////////////////////////////////////////////////////
// Point
//////////////////////////////////////////////////////////////////////////

/**
 * A point: one value a source provides, such as a temperature or
 * a fan's status.
 */
export interface Point {
  /** Id: "s.1.2", point 2 of source s.1. */
  id: string;

  /** Name, as the source gives it. */
  name: string;

  /** Point type id: "zone_air_temp_sensor". */
  type: string;

  /** Address on the source: "AI1", "40001". */
  addr: string;

  /**
   * How to read its value: a number, a boolean (0 or 1), or an
   * enum (a state's val).
   */
  kind: "num" | "bool" | "enum";

  /** Unit of a "num" value: "°F", "%". */
  unit?: string;

  /**
   * Names of the values of a "bool" or "enum" point, if it has
   * them.
   */
  enumStates?: EnumState[];

  /**
   * Description, as the source gives it; many controllers put
   * the point's meaning here.
   */
  desc?: string;

  /** Whether the point can be written to. */
  writable: boolean;
}

//////////////////////////////////////////////////////////////////////////
// EnumState
//////////////////////////////////////////////////////////////////////////

/** One named value of a "bool" or "enum" point. */
export interface EnumState {
  /** The value. */
  val: number;

  /** The value's name: "Occupied", "On". */
  name: string;
}
