// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Log } from "@astra-obi/server/log";
import type { TrendQuery } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { TrendFrame } from "@astra-obi/shared/trend-frame";
import { type Room, roomsOf } from "../client/comfort.ts";
import { addDays, dateIn, type Rollup, rollupOf, type RoomTallies, tally, tallyPoints } from "./rollup.ts";

//////////////////////////////////////////////////////////////////////////
// RollupCache
//////////////////////////////////////////////////////////////////////////

/**
 * One project's comfort tallies, kept so that trends are read
 * once for everyone who asks: today's for an hour, since trends
 * reach the data source about once an hour; the 7 days before
 * for a day, to pick up data that arrives late. Once old, they
 * are served while read again in the background; on a new day,
 * they are read at once.
 */
export class RollupCache {

  /**
   * Ctor; read failures go to `log`. `now` returns the time, in
   * ms since the epoch.
   */
  constructor(log: Log, opts: RollupCacheOptions = {}) {
    this.#now = opts.now ?? Date.now;
    const retryGap = opts.retryGap ?? RETRY_GAP;
    this.#today = new Kept({ what: "today's trends", maxAge: TODAY_MAX_AGE, retryGap, log, now: this.#now });
    this.#past = new Kept({ what: "the last 7 days' trends", maxAge: PAST_MAX_AGE, retryGap, log, now: this.#now });
  }

  /**
   * Return the rollup of `rooms`, from every room of `proj`'s
   * tallies, as kept, or read with `trends`. Throw if they have
   * not been read and can't be.
   */
  async rollup(proj: Proj, rooms: readonly Room[], trends: TrendReader): Promise<Rollup> {
    const tz = proj.meta.tz;
    const today = dateIn(tz, this.#now());
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 7));
    const all = roomsOf(proj);
    const [now, past] = await Promise.all([
      this.#today.get(today, () => this.#read(all, tz, today, today, trends)),
      this.#past.get(today, () => this.#read(all, tz, days[0], days[6], trends)),
    ]);
    const tallyOf = (id: string, date: string) => (date === today ? now : past).tallies.get(id)?.get(date);
    return rollupOf(rooms, tallyOf, today, days, now.at);
  }

  /**
   * Return the tallies of `rooms` from `startDate` to `endDate`,
   * in time zone `tz`, read with `trends`: rooms read together,
   * as many as fit in one read.
   */
  async #read(rooms: readonly Room[], tz: string, startDate: string, endDate: string, trends: TrendReader): Promise<Tallies> {
    const at = this.#now();
    const tallies: RoomTallies = new Map();
    const frames = await Promise.all(roomGroups(rooms).map((group) => trends({
      pointIds: group.flatMap(tallyPoints), startDate, endDate, interval: "15min",
    })));
    for (const frame of frames) {
      tally(rooms, frame, tz, tallies);
    }
    return { tallies, at };
  }

  /** The clock, in ms since the epoch. */
  readonly #now: () => number;

  /** Today's tallies. */
  readonly #today: Kept<Tallies>;

  /** The tallies of the 7 days before today. */
  readonly #past: Kept<Tallies>;
}

/** Options for a RollupCache, for tests. */
export interface RollupCacheOptions {
  /** The clock, in ms since the epoch; `Date.now` if none. */
  now?: () => number;

  /** How long after a failed read before another may, in ms. */
  retryGap?: number;
}

/** Return the trend data of `query`, as `cx.trends` does. */
export type TrendReader = (query: TrendQuery) => Promise<TrendFrame>;

/** Tallies, and when they were read. */
interface Tallies {
  /** The tallies, by room and date. */
  tallies: RoomTallies;

  /** When their read began, in ms since the epoch. */
  at: number;
}

/**
 * Return `rooms` that can be scored, in groups of at most
 * READ_MAX_POINTS points, each room in one group.
 */
function roomGroups(rooms: readonly Room[]): Room[][] {
  const groups: Room[][] = [];
  let group: Room[] = [];
  let points = 0;
  for (const room of rooms) {
    const n = tallyPoints(room).length;
    if (n === 0) {
      continue;
    }
    if (group.length > 0 && points + n > READ_MAX_POINTS) {
      groups.push(group);
      group = [];
      points = 0;
    }
    group.push(room);
    points += n;
  }
  return group.length === 0 ? groups : [...groups, group];
}

//////////////////////////////////////////////////////////////////////////
// Kept
//////////////////////////////////////////////////////////////////////////

/**
 * A value read for a key, such as a date. For the same key, it
 * is served while fresh, and once older than its max age, served
 * while read again in the background. For a new key, it is read
 * at once, and waited for. One read at a time for each key,
 * shared by every caller; after a failure, no read again until
 * the retry gap has passed.
 */
class Kept<T> {

  /** Ctor; `what` names the value in the log. */
  constructor(opts: { what: string; maxAge: number; retryGap: number; log: Log; now: () => number }) {
    this.#opts = opts;
  }

  /**
   * Return the value for `key`, as kept, or read with `read`.
   * Throw if it has not been read and can't be.
   */
  get(key: string, read: () => Promise<T>): Promise<T> {
    const { maxAge, retryGap, log, what, now } = this.#opts;
    const kept = this.#kept;
    if (kept !== undefined && kept.key === key) {
      if (now() - kept.at > maxAge && this.#reading?.key !== key && !this.#failedLately(key)) {
        this.#read(key, read).catch(() => log.warn(`${what}: kept the old values`));
      }
      return Promise.resolve(kept.value);
    }
    if (this.#reading?.key === key) {
      return this.#reading.value;
    }
    const failed = this.#failed;
    if (failed !== undefined && this.#failedLately(key)) {
      return Promise.reject(failed.err);
    }
    return this.#read(key, read);
  }

  /** Return the value for `key`, read now with `read`. */
  #read(key: string, read: () => Promise<T>): Promise<T> {
    const { log, what, now } = this.#opts;
    const at = now();
    const value = read().then(
      (value) => {
        if (this.#kept === undefined || this.#kept.at <= at) {
          this.#kept = { key, value, at };
        }
        this.#failed = undefined;
        return value;
      },
      (err: unknown) => {
        this.#failed = { key, at: now(), err };
        log.err(`could not read ${what}`, err);
        throw err;
      },
    );
    const reading = { key, value };
    this.#reading = reading;
    void value.finally(() => {
      if (this.#reading === reading) {
        this.#reading = undefined;
      }
    }).catch(() => {});
    return value;
  }

  /** Return whether a read of `key` failed in the retry gap. */
  #failedLately(key: string): boolean {
    const failed = this.#failed;
    return failed !== undefined && failed.key === key && this.#opts.now() - failed.at < this.#opts.retryGap;
  }

  /** What it was made with. */
  readonly #opts: { what: string; maxAge: number; retryGap: number; log: Log; now: () => number };

  /** The value last read, its key, and when its read began. */
  #kept: { key: string; value: T; at: number } | undefined;

  /** The read going now, and its key. */
  #reading: { key: string; value: Promise<T> } | undefined;

  /** The last failed read, if the read after has not worked. */
  #failed: { key: string; at: number; err: unknown } | undefined;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** How old today's tallies may get before read again: 1 hour. */
const TODAY_MAX_AGE = 60 * 60 * 1000;

/** How old past days' tallies may get before read again: 1 d. */
const PAST_MAX_AGE = 24 * 60 * 60 * 1000;

/** How long after a failed read before another may: 30 s. */
const RETRY_GAP = 30 * 1000;

/**
 * The most points one trend read asks for, so its URL stays
 * well inside what servers accept.
 */
const READ_MAX_POINTS = 100;
