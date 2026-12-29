// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { TrendAggregate, TrendInterval } from "./model.ts";

//////////////////////////////////////////////////////////////////////////
// TrendFrame
//////////////////////////////////////////////////////////////////////////

/**
 * Results from a `TrendQuery`: one list of sample times, `ts`,
 * and each point's vals, one for each time. Read a point's vals
 * as a list, or with the time of each:
 *
 *     frame.vals("s.1.2");          // [72.1, 72.4, null]
 *     frame.each("s.1.2", (ts, val) => {});
 *     frame.eachRow((ts, vals) => {});  // pointIds order
 *
 * A val is `null` if there is none at a time, and "na" if it was
 * not a number, as in `PointVal.val`.
 */
export class TrendFrame {

//////////////////////////////////////////////////////////////////////////
// Construction
//////////////////////////////////////////////////////////////////////////

  /**
   * @nodoc Framework use only.
   */
  constructor(fields: TrendFrameFields) {
    this.start     = fields.start;
    this.end       = fields.end;
    this.interval  = fields.interval;
    this.aggregate = fields.aggregate;
    this.ts        = fields.ts;
    this.pointIds  = fields.pointIds;
    this.#vals     = fields.vals;
  }

//////////////////////////////////////////////////////////////////////////
// Access
//////////////////////////////////////////////////////////////////////////

  /** Start timestamp for this frame. */
  readonly start: number;

  /** End timestamp for this frame. */
  readonly end: number;

  /** Interval of the samples results. */
  readonly interval: Exclude<TrendInterval, "auto">;

  /**
   * Aggregate function used to resample results, or "none" for
   * raw data.
   */
  readonly aggregate: Exclude<TrendAggregate, "auto"> | "none";

  /** Timestamps for each sample row. */
  readonly ts: readonly number[];

  /** Ids of its points, in the order the query asked for. */
  readonly pointIds: readonly string[];

  /**
   * Return point `id`'s vals, one for each of `ts`. Throw if it
   * has no point `id`.
   */
  vals(id: string): readonly (number | "na" | null)[] {
    if (!Object.hasOwn(this.#vals, id)) {
      throw new Error(`no point "${id}" in trend frame: ${this.pointIds.join(", ")}`);
    }
    return this.#vals[id];
  }

//////////////////////////////////////////////////////////////////////////
// Iteration
//////////////////////////////////////////////////////////////////////////

  /**
   * Call `fn` with each time and point `id`'s val then. Throw if
   * it has no point `id`.
   */
  each(id: string, fn: (ts: number, val: number | "na" | null) => void): void {
    const vals = this.vals(id);
    for (let i = 0; i < this.ts.length; i++) {
      fn(this.ts[i], vals[i]);
    }
  }

  /**
   * Call `fn` with each time and every point's val then, in
   * `pointIds` order. `vals` is one list, refilled for each
   * time: copy it to keep it.
   */
  eachRow(fn: (ts: number, vals: readonly (number | "na" | null)[]) => void): void {
    const cols = this.pointIds.map((id) => this.vals(id));
    const row: (number | "na" | null)[] = new Array(cols.length);
    for (let i = 0; i < this.ts.length; i++) {
      for (let c = 0; c < cols.length; c++) {
        row[c] = cols[c][i];
      }
      fn(this.ts[i], row);
    }
  }

//////////////////////////////////////////////////////////////////////////
// Serialization
//////////////////////////////////////////////////////////////////////////

  /**
   * @nodoc Return its fields, which `JSON.stringify` writes: a
   * `TrendFrame` made from them is the same.
   */
  toJSON(): TrendFrameFields {
    return {
      start: this.start,
      end: this.end,
      interval: this.interval,
      aggregate: this.aggregate,
      ts: this.ts,
      pointIds: this.pointIds,
      vals: this.#vals,
    };
  }

//////////////////////////////////////////////////////////////////////////
// Fields
//////////////////////////////////////////////////////////////////////////

  /** Each point's vals, by point id. */
  readonly #vals: Readonly<Record<string, readonly (number | "na" | null)[]>>;
}

//////////////////////////////////////////////////////////////////////////
// TrendFrameFields
//////////////////////////////////////////////////////////////////////////

/**
 * What a `TrendFrame` is made from, and what its JSON is. Not
 * exported: only `TrendFrame` reads and writes it. Three hourly
 * samples of two points:
 *
 *     {
 *       start: 1797483600000,
 *       end: 1797569940000,
 *       interval: "1hr",
 *       aggregate: "mean",
 *       ts: [1797483600000, 1797487200000, 1797490800000],
 *       pointIds: ["s.1.2", "s.1.3"],
 *       vals: {
 *         "s.1.2": [72.1, 72.4, null],
 *         "s.1.3": [70, 70, "na"],
 *       },
 *     }
 */
interface TrendFrameFields {
  /** Start of the first day: epoch ms. */
  start: number;

  /** Last minute of the last day: epoch ms. */
  end: number;

  /** Interval of the samples. */
  interval: Exclude<TrendInterval, "auto">;

  /** How the samples rolled up. */
  aggregate: Exclude<TrendAggregate, "auto"> | "none";

  /** Sample times, ascending: epoch ms. */
  ts: readonly number[];

  /** Ids of its points, in the order asked for. */
  pointIds: readonly string[];

  /** Each point's vals, by point id, one for each of `ts`. */
  vals: Readonly<Record<string, readonly (number | "na" | null)[]>>;
}
