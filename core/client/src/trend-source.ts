// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Reads Novant trends as series for AppContext.trends. Kept
// apart from AppContext, with no DOM or network, so it can be
// unit tested.
//
// Novant reads trends by whole days in the project's time zone,
// so each read requests the days that cover the range, then
// trims the samples back down to the range.
//

import type { Point, TrendAggregate, TrendInterval, TrendQuery } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { TrendFrame } from "@astra-obi/shared/trend-frame";
import { ianaTz } from "@astra-obi/shared/tz";
import type { Series, SeriesSource, TimeRange } from "./series.ts";

//////////////////////////////////////////////////////////////////////////
// trendSource
//////////////////////////////////////////////////////////////////////////

/** @nodoc Options for `AppContext.trends`. */
export interface TrendOpts {
  /** Interval between samples; defaults to "auto". */
  interval?: TrendInterval;

  /** How samples are aggregated; defaults to "auto". */
  aggregate?: TrendAggregate;
}

/** @nodoc Function that fetches the trend frame for a query. */
export type FetchFrame = (query: TrendQuery, signal?: AbortSignal) => Promise<TrendFrame>;

/**
 * @nodoc Return a series source that reads trends for
 * `pointIds` in `proj`, using `fetchFrame` to make requests.
 * Each read makes one request for all the points, and returns
 * one series per point in the same order. A read rejects if a
 * point is not in the project.
 */
export function trendSource(
  fetchFrame: FetchFrame,
  proj: Proj,
  pointIds: readonly string[],
  opts: TrendOpts = {},
): SeriesSource {
  return {
    read: async (range, signal) => {
      const points = pointIds.map((id) => {
        const point = findPoint(proj, id);
        if (point === undefined) {
          throw new Error(`no point "${id}" in the project`);
        }
        return point;
      });
      if (points.length === 0) {
        return [];
      }
      const frame = await fetchFrame({
        pointIds: [...new Set(pointIds)],
        ...daysOf(range, ianaTz(proj.meta.tz)),
        interval: opts.interval,
        aggregate: opts.aggregate,
      }, signal);
      return points.map((p) => trendSeries(frame, p, range));
    },
  };
}

/**
 * @nodoc Return the series for `point` in `frame`, trimmed to
 * `range` and labeled with the point name. Missing values
 * ("na") become `null`.
 */
export function trendSeries(frame: TrendFrame, point: Point, range: TimeRange): Series {
  const all = frame.vals(point.id);
  const ts: number[] = [];
  const vals: (number | null)[] = [];
  for (let i = 0; i < frame.ts.length; i++) {
    const t = frame.ts[i];
    const val = all[i];
    if (t >= range.start && t < range.end) {
      ts.push(t);
      vals.push(typeof val === "number" ? val : null);
    }
  }
  return { label: point.name, unit: point.unit, ts, vals, point };
}

//////////////////////////////////////////////////////////////////////////
// Days
//////////////////////////////////////////////////////////////////////////

/**
 * @nodoc Return the first and last day `range` covers in time
 * zone `tz`. Throw `RangeError` if the range is empty.
 */
export function daysOf(range: TimeRange, tz: string): { startDate: string; endDate: string } {
  if (!(range.end > range.start)) {
    throw new RangeError(`empty time range: ${range.start} to ${range.end}`);
  }
  return { startDate: dayOf(range.start, tz), endDate: dayOf(range.end - 1, tz) };
}

/**
 * @nodoc Return the date of `ms` in time zone `tz`, formatted
 * as "YYYY-MM-DD".
 */
export function dayOf(ms: number, tz: string): string {
  let format = dayFormats.get(tz);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    dayFormats.set(tz, format);
  }
  const parts = Object.fromEntries(format.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Date formatters, cached by time zone. */
const dayFormats = new Map<string, Intl.DateTimeFormat>();

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Return point `id` in `proj`, or `undefined` if not found. */
function findPoint(proj: Proj, id: string): Point | undefined {
  const dot = id.lastIndexOf(".");
  return dot < 0 ? undefined : proj.points(id.slice(0, dot)).find((p) => p.id === id);
}
