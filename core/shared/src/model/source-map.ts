// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// SourceMap, and its SourceMapPoint
//
// A source map is a template of points, shared by every source
// bound to it: a source's points are its map's, each with the
// source's id before the map point's, so map point 2 is s.7.2 on
// bound source s.7. Proj has every map, so every point is known
// up front, without one read per source; and a map is shared, so
// a building of 500 VAVs on one map carries its points once.
//

import type { Point } from "./point.ts";

//////////////////////////////////////////////////////////////////////////
// SourceMap
//////////////////////////////////////////////////////////////////////////

/** A source map: a template of points for the sources bound to it. */
export interface SourceMap {
  /** Id: "sm.1". */
  id: string;

  /** Name: "VAV with reheat". */
  name: string;

  /** Its points, in the map's order. */
  points: SourceMapPoint[];
}

//////////////////////////////////////////////////////////////////////////
// SourceMapPoint
//////////////////////////////////////////////////////////////////////////

/**
 * A point of a source map: a Point, but with the map's local id,
 * which a bound source's id goes before.
 */
export interface SourceMapPoint extends Omit<Point, "id"> {
  /** Local id within the map: 2, which is s.7.2 on source s.7. */
  id: number;
}
