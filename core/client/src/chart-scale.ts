// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Scales, ticks, and paths for Chart. Kept apart from Chart,
// with no DOM, so they can be unit tested.
//

import type { Point } from "@astra-obi/shared/model";
import type { TimeRange } from "./series.ts";
import { addDays, DAY, dayOf, localToUtc, startOfDay, tzOffset } from "./time.ts";

//////////////////////////////////////////////////////////////////////////
// Ranges
//////////////////////////////////////////////////////////////////////////

/** @nodoc Named time range: see `Chart`'s `RangePreset`. */
export type ScalePreset = "today" | "yesterday" | "week" | "month" | "year";

/**
 * @nodoc Return the time range `preset` stands for at `now` in
 * time zone `tz`.
 */
export function presetRange(preset: ScalePreset, tz: string, now: number): TimeRange {
  const today = dayOf(now, tz);
  const [first, days] = {
    today: [today, 1],
    yesterday: [addDays(today, -1), 1],
    week: [addDays(today, -6), 7],
    month: [addDays(today, -29), 30],
    year: [addDays(today, -364), 365],
  }[preset] as [string, number];
  return { start: startOfDay(first, tz), end: startOfDay(addDays(first, days), tz) };
}

//////////////////////////////////////////////////////////////////////////
// Value ticks
//////////////////////////////////////////////////////////////////////////

/** @nodoc A value axis: its bounds, and the ticks between. */
export interface ValScale {
  /** Bottom of the axis. */
  min: number;

  /** Top of the axis. */
  max: number;

  /** Tick values, from `min` up to `max`. */
  ticks: number[];
}

/**
 * @nodoc Return a value axis covering `min` to `max`, with
 * about `count` ticks at round numbers. A flat range is padded
 * so the line sits in the middle.
 */
export function valScale(min: number, max: number, count = 5): ValScale {
  if (min === max) {
    const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
    min -= pad;
    max += pad;
  }
  const step = niceStep((max - min) / count);
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  const round = (v: number) => Number(v.toFixed(digits));
  const lo = round(Math.floor(min / step) * step);
  const hi = round(Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let i = 0; lo + i * step <= hi + step / 2; i++) {
    ticks.push(round(lo + i * step));
  }
  return { min: lo, max: hi, ticks };
}

/** Return 1, 2, or 5 times a power of ten, at least `raw`. */
function niceStep(raw: number): number {
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}

//////////////////////////////////////////////////////////////////////////
// Time ticks
//////////////////////////////////////////////////////////////////////////

/** @nodoc A tick on the time axis. */
export interface TimeTick {
  /** Its moment, in epoch millis. */
  t: number;

  /**
   * What it marks, which picks its label: "time" for a time of
   * day, "day" for a midnight, or "month" for the 1st of one.
   */
  unit: "time" | "day" | "month";
}

/**
 * @nodoc Return ticks across `range` on round wall-clock times
 * in time zone `tz`, at most `max` of them: every 15 minutes,
 * hour, day, month, and so on.
 */
export function timeTicks(range: TimeRange, tz: string, max: number): TimeTick[] {
  const span = range.end - range.start;
  const step = STEPS.find((s) => span / s <= max);
  if (step === undefined) {
    const months = MONTH_STEPS.find((n) => span / (n * MONTH) <= max) ?? MONTH_STEPS.at(-1)!;
    return monthTicks(range, tz, months);
  }
  const ticks: TimeTick[] = [];
  if (step < DAY) {
    const off = tzOffset(range.start, tz);
    let local = Math.ceil((range.start + off) / step) * step;
    for (;;) {
      const t = localToUtc(local, tz);
      if (t >= range.end) break;
      if (t >= range.start && t !== ticks.at(-1)?.t) {
        ticks.push({ t, unit: local % DAY === 0 ? "day" : "time" });
      }
      local += step;
    }
  } else {
    let day = dayOf(range.start, tz);
    if (startOfDay(day, tz) < range.start) day = addDays(day, 1);
    for (;;) {
      const t = startOfDay(day, tz);
      if (t >= range.end) break;
      ticks.push({ t, unit: "day" });
      day = addDays(day, step / DAY);
    }
  }
  return ticks;
}

/**
 * Return ticks on the 1st of every `n` months across `range`,
 * in time zone `tz`: January, April, July, and October for 3.
 */
function monthTicks(range: TimeRange, tz: string, n: number): TimeTick[] {
  const [y, m] = dayOf(range.start, tz).split("-").map(Number);
  const ticks: TimeTick[] = [];
  for (let i = m - 1; ; i++) {
    if (i % n !== 0) continue;
    const day = `${y + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`;
    const t = startOfDay(day, tz);
    if (t >= range.end) break;
    if (t >= range.start) ticks.push({ t, unit: "month" });
  }
  return ticks;
}

/** Steps between time ticks up to two weeks, smallest first. */
const STEPS = [5, 15, 30, 60, 120, 180, 360, 720].map((m) => m * 60_000)
  .concat([1, 2, 7, 14].map((d) => d * DAY));

/** Steps between month ticks, in months, smallest first. */
const MONTH_STEPS = [1, 2, 3, 6, 12];

/** About one month in millis, to count month ticks. */
const MONTH = 30.44 * DAY;

//////////////////////////////////////////////////////////////////////////
// Paths
//////////////////////////////////////////////////////////////////////////

/**
 * @nodoc Return SVG path data through `xs` and `ys`, broken
 * wherever a y is `null`. A `step` path holds each value until
 * the next.
 */
export function linePath(xs: readonly number[], ys: readonly (number | null)[], step: boolean): string {
  let d = "";
  let prev: number | null = null;
  for (let i = 0; i < xs.length; i++) {
    const x = r(xs[i]);
    const y = ys[i];
    if (y === null) {
      prev = null;
    } else if (prev === null) {
      d += `M${x},${r(y)}`;
      prev = y;
    } else {
      d += step ? `H${x}V${r(y)}` : `L${x},${r(y)}`;
      prev = y;
    }
  }
  return d;
}

/**
 * @nodoc Return SVG path data for the area under `linePath`,
 * down to `base`.
 */
export function areaPath(xs: readonly number[], ys: readonly (number | null)[], step: boolean, base: number): string {
  let d = "";
  let first = -1;
  for (let i = 0; i <= xs.length; i++) {
    const y = i < xs.length ? ys[i] : null;
    if (y === null) {
      if (first >= 0) d += `V${r(base)}H${r(xs[first])}Z`;
      first = -1;
    } else if (first < 0) {
      first = i;
      d += `M${r(xs[i])},${r(y)}`;
    } else {
      d += step ? `H${r(xs[i])}V${r(y)}` : `L${r(xs[i])},${r(y)}`;
    }
  }
  return d;
}

/**
 * @nodoc Return SVG path data for the area between two step
 * paths through `xs`, `ys1` and `ys2`: shaded wherever both
 * have a y, broken wherever either is `null`.
 */
export function bandPath(xs: readonly number[], ys1: readonly (number | null)[], ys2: readonly (number | null)[]): string {
  let d = "";
  let first = -1;
  for (let i = 0; i <= xs.length; i++) {
    const has = i < xs.length && ys1[i] !== null && ys2[i] !== null;
    if (has && first < 0) {
      first = i;
    } else if (!has && first >= 0) {
      // along one edge, then back along the other
      d += `M${r(xs[first])},${r(ys1[first]!)}`;
      for (let j = first + 1; j < i; j++) {
        d += `H${r(xs[j])}V${r(ys1[j]!)}`;
      }
      d += `V${r(ys2[i - 1]!)}`;
      for (let j = i - 2; j >= first; j--) {
        d += `V${r(ys2[j]!)}H${r(xs[j])}`;
      }
      d += "Z";
      first = -1;
    }
  }
  return d;
}

/** Return `n` rounded to a tenth of a pixel. */
function r(n: number): number {
  return Math.round(n * 10) / 10;
}

//////////////////////////////////////////////////////////////////////////
// Lookup
//////////////////////////////////////////////////////////////////////////

/**
 * @nodoc Return the index of the time in `ts`, sorted, nearest
 * to `t`; -1 if `ts` is empty.
 */
export function nearestIndex(ts: readonly number[], t: number): number {
  if (ts.length === 0) return -1;
  let lo = 0;
  let hi = ts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ts[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && t - ts[lo - 1] <= ts[lo] - t ? lo - 1 : lo;
}

//////////////////////////////////////////////////////////////////////////
// Formatting
//////////////////////////////////////////////////////////////////////////

/**
 * @nodoc Return value `val` as text, with `unit`: "72.4°F",
 * "45 %", or a bool or enum `point`'s state name, such as
 * "Occupied". Missing values are an em dash.
 */
export function formatVal(val: number | null, unit?: string, point?: Point): string {
  if (val === null) return "—";
  const state = point?.enumStates?.find((s) => s.val === val);
  if (state !== undefined) return state.name;
  const num = val.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (unit === undefined || unit === "") return num;
  return unit.startsWith("°") ? num + unit : `${num} ${unit}`;
}
