// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Calendar math in a given time zone, for trends and charts.
// Each `tz` here is a full IANA name, such as "America/New_York"
// (see `ianaTz`).
//

/** One day in millis, ignoring daylight saving. */
export const DAY = 86_400_000;

//////////////////////////////////////////////////////////////////////////
// Days
//////////////////////////////////////////////////////////////////////////

/**
 * Return the date of `ms` in time zone `tz`, formatted as
 * "YYYY-MM-DD".
 */
export function dayOf(ms: number, tz: string): string {
  const p = partsOf(ms, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Return the date `n` days after `day`, both "YYYY-MM-DD". */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Return the moment day `day` starts in time zone `tz`. */
export function startOfDay(day: string, tz: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return localToUtc(Date.UTC(y, m - 1, d), tz);
}

//////////////////////////////////////////////////////////////////////////
// Offsets
//////////////////////////////////////////////////////////////////////////

/**
 * Return how far time zone `tz` is ahead of UTC at `ms`, in
 * millis: -18000000 for New York in winter.
 */
export function tzOffset(ms: number, tz: string): number {
  const p = partsOf(ms, tz);
  const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return local - (ms - (((ms % 1000) + 1000) % 1000));
}

/**
 * Return the moment that a wall clock in time zone `tz` reads
 * as `local`, given as if it were UTC. In the hour skipped when
 * clocks go forward, return the moment an hour later.
 */
export function localToUtc(local: number, tz: string): number {
  const guess = local - tzOffset(local, tz);
  return local - tzOffset(guess, tz);
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Return the calendar fields of `ms` in time zone `tz`. */
function partsOf(ms: number, tz: string): Record<string, string> {
  let format = formats.get(tz);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    formats.set(tz, format);
  }
  return Object.fromEntries(format.formatToParts(ms).map((p) => [p.type, p.value]));
}

/** Date formatters, cached by time zone. */
const formats = new Map<string, Intl.DateTimeFormat>();
