// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Props } from "./props.ts";

//////////////////////////////////////////////////////////////////////////
// Point
//////////////////////////////////////////////////////////////////////////

/**
 * Point models the resolved point on a `Source`. Sources define
 * points using a reusable `SourceMap`.  The `Point` echos most
 * of what the source map has defined, but will add the resovled
 * qualfied point `id`, eg: `s.1.3`
 */
export interface Point {
  /** Resolved point id on parent source, eg: "s.1.2". */
  id: string;

  /** Human readable name of point. */
  name: string;

  /** Point type id, eg: "zone_air_temp_sensor". */
  type: string;

  /** Protocol specific address used to read/write point data, eg: "av.5". */
  addr: string;

  /**
   * Kind for point data.  Novant stores all points as a 64-bit
   * floating point, so `kind` is used to inform the shape:
   *  - `num`: a numeric floating point value
   *  - `bool`: a boolean value (0=false, 1=true)
   *  - `enum`: an enumerated state where value is the ordinal
   */
  kind: "num" | "bool" | "enum";

  /**
   * Engineering unit for point values, eg: "°F", "%", or
   * `undefined` if unknown.
   */
  unit?: string;

  /**
   * Optional meta-data for enumerated states for `bool` or `enum`
   * points, or `undefined` if not applicable or not provided.
   */
  enumStates?: EnumState[];

  /**
   * Description for this point, or `undefined` if not provided.
   */
  desc?: string;

  /** True if this point is writable or `false` if read-only. */
  writable: boolean;

  /**
   * Properties configured for this point, such as its "mode",
   * "heating" or "cooling"; its "modifier", "effective" for
   * the value in control now; or its "schedule", "unoccupied"
   * for one used only while a space is empty.
   */
  props: Props;
}

//////////////////////////////////////////////////////////////////////////
// EnumState
//////////////////////////////////////////////////////////////////////////

/** An enumerated state value for a `bool` or `enum` point. */
export interface EnumState {
  /** Ordingal value of state. */
  val: number;

  /** Human readable name of state, eg: "Occupied", "On". */
  name: string;
}
