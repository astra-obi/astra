// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// TrendQuery
//////////////////////////////////////////////////////////////////////////

/**
 * Query configuration for a trend request.
 */
export interface TrendQuery {

  /** Point ids to request in this query, eg: `["s.1.2", "s.1.3"]`. */
  pointIds: string[];

  /** Start date of query, in project's time zone, eg: `"2026-12-17"`. */
  startDate: string;

  /** End date for query, inclusive, in the project's time zone. */
  endDate: string;

  /**
   * Granularity of the results: the time between samples. If the
   * interval is longer than a point's trended interval, `aggregate`
   * is used to rollup the sample to suite the span.
   */
  interval?: TrendInterval;

  /**
   * Aggregate function used to resample trend data if required
   * for `interval`.
   */
  aggregate?: TrendAggregate;
}

/** Time between samples: see {@link TrendQuery.interval}. */
export type TrendInterval = "auto" | "raw" | "5min" | "15min" | "30min" | "1hr" | "1day" | "1mo";

/** How samples roll up: see {@link TrendQuery.aggregate}. */
export type TrendAggregate = "auto" | "mean" | "sum" | "min" | "max" | "diff";
