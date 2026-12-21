// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { PointVal, TrendQuery } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { TrendFrame } from "@astra-obi/shared/trend-frame";
import type { Log } from "./log.ts";

//////////////////////////////////////////////////////////////////////////
// AppServerContext
//////////////////////////////////////////////////////////////////////////

/**
 * Server side session context for apps: the project a request
 * is for, and its data.
 */
export interface AppServerContext {
  /** Log for this context. */
  readonly log: Log;

  /** Current project for this context. */
  proj(): Promise<Proj>;

  /**
   * Return the current values of every point of sources
   * `sourceIds`, all in one list. `pointTypes` is optional:
   * give it to read only the points of those types.
   *
   *     const all = await cx.vals(["s.3", "s.4"]);
   *     const temps = await cx.vals(["s.3", "s.4"], ["zone_air_temp_sensor"]);
   */
  vals(sourceIds: readonly string[], pointTypes?: readonly string[]): Promise<PointVal[]>;

  /**
   * Return the trend data `query` asks for. Throw if the data
   * source refuses it: a span longer than it keeps, say.
   *
   *     const frame = await cx.trends({
   *       pointIds: ["s.3.12"], startDate: "2026-12-14", endDate: "2026-12-20",
   *     });
   */
  trends(query: TrendQuery): Promise<TrendFrame>;
}
