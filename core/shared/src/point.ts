// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Points and their current values, read from a source. Points are not part
// of Proj: a project has too many to load up front, so they are read for one
// source at a time. Field names follow Novant's, in camelCase.
//

//////////////////////////////////////////////////////////////////////////
// Point
//////////////////////////////////////////////////////////////////////////

/** A point: one value a source provides, such as a temperature or a fan's status. */
export interface Point {
  /** Scoped id: "s.1.2", point 2 of source s.1. */
  id: string;

  /** Name, as the source gives it. */
  name: string;

  /** Point type id: "zone_air_temp_sensor". */
  type: string;

  /** Address on the source: "AI1", "40001". */
  addr: string;

  /** How to read its value: a number, a boolean (0 or 1), or an enum (a state's val). */
  kind: "num" | "bool" | "enum";

  /** Unit of a "num" value: "°F", "%". */
  unit?: string;

  /** Names of the values of a "bool" or "enum" point, if it has them. */
  enumStates?: EnumState[];

  /** Description, as the source gives it; many controllers put the point's meaning here. */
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

//////////////////////////////////////////////////////////////////////////
// PointVal
//////////////////////////////////////////////////////////////////////////

/** A point's current value, as last read from its source. */
export interface PointVal {
  /** The point's scoped id: "s.1.2". */
  id: string;

  /**
   * The value: a number ("bool" is 0 or 1, "enum" a state's val); "na" if
   * the source gave a value that is not a number; null if none is known.
   */
  val: number | "na" | null;

  /** How the last read went: "ok", "fault" (it failed), or "unknown". */
  status: "ok" | "fault" | "unknown";
}
