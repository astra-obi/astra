// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra model: Novant's model of a building, one type per file
// in model/, re-exported here so code imports them all from one
// place:
//
//   import type { Asset, Zone } from "@astra-obi/shared/model";
//
// Always `import type`: the server strips type imports from what
// it sends the browser, so the browser never loads this file.
// Files inside model/ import each other directly, never through
// here, so no import cycles.
//

export type { Asset } from "./model/asset.ts";
export type { Entity, EntityList } from "./model/entity.ts";
export type { Finding } from "./model/finding.ts";
export type { EnumState, Point } from "./model/point.ts";
export type { PointVal } from "./model/point-val.ts";
export type { ProjMeta } from "./model/proj-meta.ts";
export type { Props } from "./model/props.ts";
export type { Source } from "./model/source.ts";
export type { SourceMap, SourceMapPoint } from "./model/source-map.ts";
export type { Space } from "./model/space.ts";
export type { System } from "./model/system.ts";
export type { TrendAggregate, TrendInterval, TrendQuery } from "./model/trend-query.ts";
export type { Zone } from "./model/zone.ts";
