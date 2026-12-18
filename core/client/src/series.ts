// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point } from "@astra-obi/shared/model";

//////////////////////////////////////////////////////////////////////////
// Series
//////////////////////////////////////////////////////////////////////////

/**
 * A set of values over time, ready to plot in a chart. Series
 * usually come from Novant trends (see `AppContext.trends`),
 * but you can also compute them, or build them by hand:
 *
 *     const baseline: Series = {
 *       id: "baseline",
 *       label: "Baseline",
 *       unit: "°F",
 *       ts: [1797483600000, 1797487200000],
 *       vals: [70, 71],
 *     };
 */
export interface Series {
  /**
   * Unique id of this series in a chart, used to set its
   * options. Novant trends use the point id, such as "s.1.2".
   */
  id: string;

  /** Label for this series. */
  label: string;

  /** Unit for series values, eg: "°F", or `undefined` if none. */
  unit?: string;

  /** Timestamps for this series in epoch ms. */
  ts: readonly number[];

  /** Its vals, one for each of `ts`: `null` for none. */
  vals: readonly (number | null)[];

  /**
   * The point it is the trend of, if any: to show a bool or enum
   * point's vals by name, and plot them in steps.
   */
  point?: Point;
}

//////////////////////////////////////////////////////////////////////////
// SeriesSource
//////////////////////////////////////////////////////////////////////////

/**
 * Where series come from: anything that can read them for a
 * time range, such as points' trends (`AppContext.trends`), or
 * an app's own server route:
 *
 *     const usage: SeriesSource = {
 *       read: (range, signal) => cx.fetchJson(`/usage?start=${range.start}`, { signal }),
 *     };
 *
 * or vals at hand:
 *
 *     const fixed: SeriesSource = { read: async () => [baseline] };
 */
export interface SeriesSource {
  /**
   * Return its series over `range`, one or more. Stop, and
   * reject, if `signal` aborts.
   */
  read(range: TimeRange, signal?: AbortSignal): Promise<Series[]>;
}

//////////////////////////////////////////////////////////////////////////
// TimeRange
//////////////////////////////////////////////////////////////////////////

/** Time range in epoch millis. */
export interface TimeRange {
  /** Start timestamp, inclusive. */
  start: number;

  /** End timestamp, exclusive. */
  end: number;
}
