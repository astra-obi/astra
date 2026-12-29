// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Data infrastructure layer
//

import type {
  Asset, Finding, PointVal, ProjMeta, Source, SourceMap, Space, System, TrendQuery, Zone,
} from "@astra-obi/shared/model";
import type { TrendFrame } from "@astra-obi/shared/trend-frame";
import type { TypeDefs } from "@astra-obi/shared/type-defs";

/**
 * Base class for a `dx` implementations. Dx provides the data
 * infrastructure layer integration for Astra.
 */
export abstract class Dx {
  /** Return the project's metadata. */
  abstract projMeta(): Promise<ProjMeta>;

  /** Return the project's zones. */
  abstract zones(): Promise<Zone[]>;

  /** Return the project's spaces. */
  abstract spaces(): Promise<Space[]>;

  /** Return the project's systems. */
  abstract systems(): Promise<System[]>;

  /** Return the project's assets. */
  abstract assets(): Promise<Asset[]>;

  /** Return the project's sources. */
  abstract sources(): Promise<Source[]>;

  /** Return the project's source maps, with their points. */
  abstract sourceMaps(): Promise<SourceMap[]>;

  /**
   * Return the current values of every point of sources
   * `sourceIds`, all in one list. `pointTypes` is optional:
   * give it to read only the points of those types.
   */
  abstract vals(sourceIds: readonly string[], pointTypes?: readonly string[]): Promise<PointVal[]>;

  /**
   * Return the trend data `query` asks for. Throw a
   * DxRequestError if the data source refuses it as a bad
   * request: a span longer than it keeps, say.
   */
  abstract trends(query: TrendQuery): Promise<TrendFrame>;

  /**
   * Return the project's findings from month `startMonth` to
   * `endMonth`, inclusive, each as "YYYY-MM".
   */
  abstract findings(startMonth: string, endMonth: string): Promise<Finding[]>;

  /** Return the entity types and props: the same for every project. */
  abstract typeDefs(): Promise<TypeDefs>;
}

//////////////////////////////////////////////////////////////////////////
// DxRequestError
//////////////////////////////////////////////////////////////////////////

/**
 * Thrown by a dx when its data source refuses a request as bad;
 * the message says why, for the user.
 */
export class DxRequestError extends Error {}
