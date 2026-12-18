// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { TrendQuery } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { TrendFrame } from "@astra-obi/shared/trend-frame";
import { ianaTz } from "@astra-obi/shared/tz";
import { dayOf } from "./trend-source.ts";

//////////////////////////////////////////////////////////////////////////
// TrendCache
//////////////////////////////////////////////////////////////////////////

/**
 * @nodoc Cache of trend frames shared by every page, so going
 * back to a page, or changing a chart's range within the same
 * days, does not ask Novant for the same trends again.
 *
 * Frames are cached by project and query, and the least
 * recently used are dropped once the cache is full. Past days
 * never change, so those frames stay until dropped; a frame
 * that includes today expires after `liveMaxAge`, so live
 * charts still pick up new samples. Requests still in flight
 * are cached too, so reads of the same trends at the same time
 * share one request, and a failed request is dropped so the
 * next read tries again.
 */
export class TrendCache {
  /**
   * Make a cache that fetches frames with `fetchFrame`.
   * Options are mostly for tests.
   */
  constructor(fetchFrame: (query: TrendQuery) => Promise<TrendFrame>, opts: TrendCacheOpts = {}) {
    this.#fetchFrame = fetchFrame;
    this.#size = opts.size ?? 32;
    this.#liveMaxAge = opts.liveMaxAge ?? 60_000;
    this.#now = opts.now ?? Date.now;
  }

  /**
   * Return the frame for `query` in `proj`, from the cache if
   * it has a fresh one, or else from a new request. Reject if
   * `signal` aborts first; the request itself keeps going, so
   * its frame is still cached for the next read.
   */
  read(proj: Proj, query: TrendQuery, signal?: AbortSignal): Promise<TrendFrame> {
    if (signal?.aborted) {
      return Promise.reject(signal.reason);
    }
    const key = cacheKey(proj, query);
    let entry = this.#entries.get(key);
    if (entry !== undefined && this.#now() < entry.expires) {
      // move it to the end, as the most recently used
      this.#entries.delete(key);
      this.#entries.set(key, entry);
    } else {
      entry = this.#fetch(proj, key, query);
    }
    return abortable(entry.frame, signal);
  }

  /** Number of frames cached, including requests in flight. */
  get size(): number {
    return this.#entries.size;
  }

  /** Start a request for `query`, and cache it under `key`. */
  #fetch(proj: Proj, key: string, query: TrendQuery): Entry {
    const live = query.endDate >= dayOf(this.#now(), ianaTz(proj.meta.tz));
    const entry: Entry = { frame: this.#fetchFrame(query), expires: Infinity };
    entry.frame.then(
      () => {
        if (live) entry.expires = this.#now() + this.#liveMaxAge;
      },
      () => {
        if (this.#entries.get(key) === entry) this.#entries.delete(key);
      },
    );
    this.#entries.delete(key);
    this.#entries.set(key, entry);
    for (const old of this.#entries.keys()) {
      if (this.#entries.size <= this.#size) break;
      this.#entries.delete(old);
    }
    return entry;
  }

  readonly #fetchFrame: (query: TrendQuery) => Promise<TrendFrame>;
  readonly #size: number;
  readonly #liveMaxAge: number;
  readonly #now: () => number;

  /** Cached frames, least recently used first. */
  readonly #entries = new Map<string, Entry>();
}

//////////////////////////////////////////////////////////////////////////
// TrendCacheOpts
//////////////////////////////////////////////////////////////////////////

/** @nodoc Options for a `TrendCache`. */
export interface TrendCacheOpts {
  /** Most frames to keep; defaults to 32. */
  size?: number;

  /** How long a frame that includes today stays fresh, in ms. */
  liveMaxAge?: number;

  /** Current time in epoch millis; defaults to `Date.now`. */
  now?: () => number;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** A cached frame, or the request for it. */
interface Entry {
  /** The frame, once the request completes. */
  frame: Promise<TrendFrame>;

  /** When the frame goes stale, in epoch millis. */
  expires: number;
}

/**
 * Return the cache key for `query` in `proj`. Point order and
 * duplicates don't matter, since a frame looks up each point
 * by id.
 */
function cacheKey(proj: Proj, query: TrendQuery): string {
  const ids = [...new Set(query.pointIds)].sort();
  return JSON.stringify([
    proj.meta.id, ids, query.startDate, query.endDate,
    query.interval ?? "auto", query.aggregate ?? "auto",
  ]);
}

/**
 * Return `promise`, or reject with `signal`'s reason if it
 * aborts first.
 */
function abortable<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (signal === undefined) {
    return promise;
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (v) => { signal.removeEventListener("abort", onAbort); resolve(v); },
      (e) => { signal.removeEventListener("abort", onAbort); reject(e); },
    );
  });
}
