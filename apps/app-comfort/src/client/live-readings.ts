// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { PointVal } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import { type Reading, readingOf, type Room, ROOM_POINT_TYPES } from "./comfort.ts";

//////////////////////////////////////////////////////////////////////////
// LiveReadings
//////////////////////////////////////////////////////////////////////////

/**
 * How some rooms are now, kept live through a page's `cx`: the
 * sources of their points are read now, and again every few
 * seconds, until the page hides; only the points a room shows,
 * not every point of each source. Watchers are called once
 * after each burst of reads, not once per source.
 */
export class LiveReadings {

  /** Start reading the points of `rooms` through `cx`. */
  constructor(cx: AppContext, rooms: readonly Room[]) {
    const sourceIds = new Set(rooms.flatMap((r) => r.sourceIds));
    const waiting = new Set(sourceIds);
    const { promise, resolve } = Promise.withResolvers<void>();
    this.#first = promise;
    const heard = (sourceId: string) => {
      waiting.delete(sourceId);
      if (waiting.size === 0) resolve();
    };
    if (waiting.size === 0) resolve();
    for (const sourceId of sourceIds) {
      cx.watchVals(sourceId,
        (vals) => {
          for (const v of vals) this.#vals.set(v.id, v);
          this.#read.add(sourceId);
          if (vals.some((v) => v.status === "ok")) {
            this.#ok.add(sourceId);
          } else {
            this.#ok.delete(sourceId);
          }
          this.#failed.delete(sourceId);
          heard(sourceId);
          this.#changed();
        },
        {
          pointTypes: ROOM_POINT_TYPES,
          onFail: () => {
            this.#failed.add(sourceId);
            heard(sourceId);
            this.#changed();
          },
        },
      );
    }
  }

  /**
   * Return a promise that resolves once every source has been
   * read, or failed, once; or after `ms`, whichever is first,
   * so one slow source cannot hold up a page.
   */
  firstRead(ms = 3000): Promise<void> {
    return Promise.race([this.#first, new Promise<void>((r) => setTimeout(r, ms))]);
  }

  /**
   * Return how `room` is now, or `undefined` until any source
   * of its points has been read.
   */
  reading(room: Room): Reading | undefined {
    return room.sourceIds.some((id) => this.#read.has(id)) ? readingOf(room, this.#vals) : undefined;
  }

  /**
   * Return true while a source of `room`'s points cannot be
   * read: what it shows is from the last read that worked.
   */
  isStale(room: Room): boolean {
    return room.sourceIds.some((id) => this.#failed.has(id));
  }

  /**
   * Return true if source `sourceId` is reporting: its last read
   * worked, with a good value for any point a room shows.
   */
  isReporting(sourceId: string): boolean {
    return this.#ok.has(sourceId) && !this.#failed.has(sourceId);
  }

  /** Call `fn` each time readings change. */
  onChange(fn: () => void): void {
    this.#fns.push(fn);
  }

  /** Call the watchers soon, once for every read until then. */
  #changed(): void {
    if (this.#pending) {
      return;
    }
    this.#pending = true;
    setTimeout(() => {
      this.#pending = false;
      for (const fn of this.#fns) {
        try {
          fn();
        } catch (err) {
          console.error("comfort: watcher failed", err);
        }
      }
    }, 50);
  }

  /**
   * Resolves once every source has been read, or failed,
   * once.
   */
  readonly #first: Promise<void>;

  /** The last value read of each point, by id. */
  readonly #vals = new Map<string, PointVal>();

  /** The sources read at least once. */
  readonly #read = new Set<string>();

  /** The sources whose last read had a good value. */
  readonly #ok = new Set<string>();

  /** The sources whose last read failed. */
  readonly #failed = new Set<string>();

  /** Who to call when readings change. */
  readonly #fns: (() => void)[] = [];

  /** Whether the watchers will be called soon. */
  #pending = false;
}
