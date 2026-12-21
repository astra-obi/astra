// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point } from "@astra-obi/shared/model";
import type { TrendFrame } from "@astra-obi/shared/trend-frame";
import { ianaTz } from "@astra-obi/shared/tz";
import { COMFORT_DEFAULTS, collator, readingBy, type Room, tempState } from "../client/comfort.ts";

//////////////////////////////////////////////////////////////////////////
// Rollup
//////////////////////////////////////////////////////////////////////////

/**
 * How comfortable some rooms have been: the share of their
 * occupied time in range, today so far and on each of the 7
 * days before, as the Comfort guide defines it under Comfort
 * score.
 */
export interface Rollup {
  /** Today so far, in the project's time zone. */
  today: DayScore;

  /** The 7 days before today, oldest first. */
  days: DayScore[];

  /** The 7 days before today, all together. */
  week: Score;

  /** Each floor the rooms are on, by name, with its scores. */
  floors: FloorScore[];

  /** When today's trends were read, in ms since the epoch. */
  at: number;
}

/** A score over some time. */
export interface Score {
  /** The samples in range. */
  inRange: number;

  /** The samples counted. */
  counted: number;

  /**
   * The samples in range as a percent of those counted, or
   * `null` if none were.
   */
  pct: number | null;
}

/** A score over one day. */
export interface DayScore extends Score {
  /** The day: "2026-12-21". */
  date: string;
}

/** The scores of the rooms on one floor. */
export interface FloorScore {
  /** The floor's space id. */
  id: string;

  /** The floor's name. */
  name: string;

  /** Its score today so far. */
  today: Score;

  /** Its score over the 7 days before today. */
  week: Score;
}

/**
 * Return the rollup of `rooms` from their tallies, which
 * `tallyOf` returns by room and date, for `today` and the 7
 * `days` before it; `at` is when today's trends were read.
 */
export function rollupOf(
  rooms: readonly Room[],
  tallyOf: (roomId: string, date: string) => Tally | undefined,
  today: string,
  days: readonly string[],
  at: number,
): Rollup {
  const score = (rs: readonly Room[], dates: readonly string[]) =>
    scoreOf(rs.flatMap((r) => dates.flatMap((d) => tallyOf(r.space.id, d) ?? [])));
  const floors = new Map<string, Room[]>();
  for (const room of rooms) {
    if (room.parent !== undefined) {
      floors.set(room.parent.id, [...(floors.get(room.parent.id) ?? []), room]);
    }
  }
  return {
    today: { date: today, ...score(rooms, [today]) },
    days: days.map((date) => ({ date, ...score(rooms, [date]) })),
    week: score(rooms, days),
    floors: [...floors.values()]
      .map((rs) => ({ id: rs[0].parent!.id, name: rs[0].parent!.name, today: score(rs, [today]), week: score(rs, days) }))
      .sort((a, b) => collator.compare(a.name, b.name)),
    at,
  };
}

/** Return the score of `tallies`, all together. */
function scoreOf(tallies: readonly Tally[]): Score {
  let inRange = 0;
  let counted = 0;
  for (const t of tallies) {
    inRange += t.inRange;
    counted += t.counted;
  }
  return { inRange, counted, pct: counted === 0 ? null : (100 * inRange) / counted };
}

//////////////////////////////////////////////////////////////////////////
// Tally
//////////////////////////////////////////////////////////////////////////

/** The samples of a room counted on one day, and in range. */
export interface Tally {
  /** The samples in range. */
  inRange: number;

  /**
   * The samples counted: those while occupied, with a
   * temperature and a range.
   */
  counted: number;
}

/** Tallies by room, its space id, then by date. */
export type RoomTallies = Map<string, Map<string, Tally>>;

/**
 * Return the ids of the points the score of `room` reads: its
 * temperature, setpoints, and occupancy; none if it has no
 * temperature or no setpoint, so it can't be scored.
 */
export function tallyPoints(room: Room): string[] {
  const { temp, setpoints, occupied } = room.points;
  if (temp === undefined || setpoints.length === 0) {
    return [];
  }
  return [temp, ...setpoints, ...(occupied === undefined ? [] : [occupied])].map((p) => p.id);
}

/**
 * Tally each of `rooms` whose points `frame` has, into `into`,
 * by its days in time zone `tz`. A sample counts while the room
 * is occupied, by its occupancy point, or by the default hours
 * if it has none or no value then; and if it has a temperature
 * and a range then. It is in range if its temperature is.
 */
export function tally(rooms: readonly Room[], frame: TrendFrame, tz: string, into: RoomTallies): void {
  const timeOf = localTimes(tz);
  const times = frame.ts.map(timeOf);
  const has = new Set(frame.pointIds);
  for (const room of rooms) {
    const ids = tallyPoints(room);
    if (ids.length === 0 || !ids.every((id) => has.has(id))) {
      continue;
    }
    const cols = new Map(ids.map((id) => [id, frame.vals(id)]));
    for (let i = 0; i < times.length; i++) {
      const r = readingBy(room, (p) => sampleOf(p, cols.get(p.id)?.[i]));
      const state = tempState(r);
      if (state === "unknown" || !(r.occupied ?? isDefaultOccupied(times[i]))) {
        continue;
      }
      let byDate = into.get(room.space.id);
      if (byDate === undefined) {
        byDate = new Map();
        into.set(room.space.id, byDate);
      }
      let t = byDate.get(times[i].date);
      if (t === undefined) {
        t = { inRange: 0, counted: 0 };
        byDate.set(times[i].date, t);
      }
      t.counted++;
      if (state === "ok") {
        t.inRange++;
      }
    }
  }
}

/**
 * Return trend val `v` of point `p` as a number, or `undefined`
 * if it has none. An enum or bool is rounded to a state, since
 * a sample that averages a change of state falls between.
 */
function sampleOf(p: Point, v: number | "na" | null | undefined): number | undefined {
  if (typeof v !== "number") {
    return undefined;
  }
  return p.kind === "num" ? v : Math.round(v);
}

/** Return whether time `t` is in the default occupied hours. */
function isDefaultOccupied(t: LocalTime): boolean {
  const { days, start, end } = COMFORT_DEFAULTS.occupied;
  return (days as readonly number[]).includes(t.day) && t.hour >= start && t.hour < end;
}

//////////////////////////////////////////////////////////////////////////
// Dates
//////////////////////////////////////////////////////////////////////////

/** Return the date at `ms` in time zone `tz`: "2026-12-21". */
export function dateIn(tz: string, ms: number): string {
  return localTimes(tz)(ms).date;
}

/**
 * Return date `date` moved by `n` days: `addDays("2026-12-01",
 * -1)` is "2026-11-30".
 */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

/** A time as a clock in the project shows it. */
interface LocalTime {
  /** Its date: "2026-12-21". */
  date: string;

  /** Its day of the week, 1 Monday to 7 Sunday. */
  day: number;

  /** Its hour, 0 to 23. */
  hour: number;
}

/**
 * Return a function that returns the local time of a time in ms
 * since the epoch, in time zone `tz`.
 */
function localTimes(tz: string): (ms: number) => LocalTime {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: ianaTz(tz),
    year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", hourCycle: "h23",
  });
  return (ms) => {
    const parts = Object.fromEntries(format.formatToParts(ms).map((p) => [p.type, p.value]));
    return {
      date: `${parts.year}-${parts.month}-${parts.day}`,
      day: WEEKDAYS.indexOf(parts.weekday) + 1,
      hour: Number(parts.hour),
    };
  };
}

/** The days of the week, as `localTimes` reads them. */
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A day, in ms. */
const DAY = 24 * 60 * 60 * 1000;
