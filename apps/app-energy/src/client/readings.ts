// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import type { Series, SeriesSource, TimeRange } from "@astra-obi/client/series";
import { addDays, dateOf, DEMAND_TYPES, meterPoints, peakOf, usedOver, valsOn } from "./energy.ts";

//////////////////////////////////////////////////////////////////////////
// MeterReading
//////////////////////////////////////////////////////////////////////////

/**
 * What a meter's trends say it has used today, and its peak
 * demand, each beside yesterday's by the same time of day. Each
 * is `null` if not known. Trends run about an hour behind, so
 * today is as far as they go.
 */
export interface MeterReading {
  /** What it has used today, in its total's unit. */
  used: number | null;

  /** What it had used by this time yesterday. */
  usedBefore: number | null;

  /** Its highest demand today, in its demand's unit. */
  peak: number | null;

  /** Its highest demand by this time yesterday. */
  peakBefore: number | null;
}

//////////////////////////////////////////////////////////////////////////
// readMeters
//////////////////////////////////////////////////////////////////////////

/**
 * Read the trends of `meters` over today and yesterday, and
 * return what each read, by asset id: in two requests, one for
 * the running totals and one for demand, averaged over each 15
 * minutes. Throw if they cannot be read.
 */
export async function readMeters(cx: AppContext, meters: readonly Asset[]): Promise<Map<string, MeterReading>> {
  const proj = cx.proj();
  const tz = proj.meta.tz;
  const now = Date.now();
  const today = dateOf(now, tz);
  const yesterday = addDays(today, -1);
  const byThen = now - DAY;

  // three days back is well before yesterday began, even on a
  // day the clocks change; the days are picked out by date
  const range = { start: now - 3 * DAY, end: now };
  const points = meters.map((m) => meterPoints(proj, m));
  const totals = points.flatMap((p) => p.total ?? []);
  const demands = points.flatMap((p) => p.demand ?? []);
  const [totalSeries, demandSeries] = await Promise.all([
    readAll(cx.trends(totals.map((p) => p.id)), totals, range),
    readAll(cx.trends(demands.map((p) => p.id), { interval: "15min", aggregate: "mean" }), demands, range),
  ]);

  const readings = new Map<string, MeterReading>();
  meters.forEach((m, i) => {
    const total = totalSeries.get(points[i].total?.id ?? "");
    const demand = demandSeries.get(points[i].demand?.id ?? "");
    const on = (s: Series | undefined, day: string, until?: number) =>
      s === undefined ? [] : valsOn(s.ts, s.vals, day, tz, until);
    readings.set(m.id, {
      used: usedOver(on(total, today)),
      usedBefore: usedOver(on(total, yesterday, byThen)),
      peak: peakOf(on(demand, today)),
      peakBefore: peakOf(on(demand, yesterday, byThen)),
    });
  });
  return readings;
}

/**
 * Return the series `source` reads over `range`, by point id;
 * none, with no request, if `points` is empty.
 */
async function readAll(
  source: SeriesSource,
  points: readonly Point[],
  range: TimeRange,
): Promise<Map<string, Series>> {
  if (points.length === 0) {
    return new Map();
  }
  const series = await source.read(range);
  return new Map(series.map((s) => [s.id, s]));
}

//////////////////////////////////////////////////////////////////////////
// watchDemand
//////////////////////////////////////////////////////////////////////////

/**
 * Watch the live value of demand point `point` through `cx`:
 * call `fn` with it now and each time it is read again; `null`
 * if it has none, or is in fault. Call `onFail`, if given, each
 * time a read fails.
 */
export function watchDemand(
  cx: AppContext,
  point: Point,
  fn: (val: number | null) => void,
  onFail?: () => void,
): void {
  const sourceId = point.id.slice(0, point.id.lastIndexOf("."));
  cx.watchVals(sourceId, (vals) => {
    const v = vals.find((x) => x.id === point.id);
    fn(v !== undefined && v.status === "ok" && typeof v.val === "number" ? v.val : null);
  }, { pointTypes: DEMAND_TYPES, onFail });
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** A day in ms, ignoring daylight saving. */
const DAY = 86_400_000;
