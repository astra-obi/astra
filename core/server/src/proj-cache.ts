// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Proj } from "@astra-obi/shared/proj";
import type { Dx } from "./dx.ts";
import type { Log } from "./log.ts";
import { readProj } from "./read-proj.ts";

/** How old a project may get before it is read again: 15 min. */
const MAX_AGE = 15 * 60 * 1000;

/**
 * How long after a read starts before another may: 30 s. Also
 * how long a refresh is skipped after a read.
 */
const RETRY_GAP = 30 * 1000;

//////////////////////////////////////////////////////////////////////////
// ProjCache
//////////////////////////////////////////////////////////////////////////

/** Each project, as last read from a dx. */
export class ProjCache {
  readonly #dx: Dx;
  readonly #log: Log;
  readonly #maxAge: number;
  readonly #retryGap: number;
  readonly #now: () => number;

  /** The project, once read. */
  #proj: Proj | undefined;

  /** When the last good read finished. */
  #readAt = -Infinity;

  /** When the last read started. */
  #triedAt = -Infinity;

  /** Why the last read failed, if it did. */
  #error: unknown;

  /** The read in flight, which every caller shares. */
  #reading: Promise<Proj> | undefined;

  /** Ctor, reading from `dx`, and logging failures to `log`. */
  constructor(dx: Dx, log: Log, opts: ProjCacheOptions = {}) {
    this.#dx = dx;
    this.#log = log;
    this.#maxAge = opts.maxAge ?? MAX_AGE;
    this.#retryGap = opts.retryGap ?? RETRY_GAP;
    this.#now = opts.now ?? Date.now;
  }

  /**
   * Read the project, at startup. Return it, or undefined if it
   * cannot be read: that is logged, and the next ask tries
   * again.
   */
  async load(): Promise<Proj | undefined> {
    try {
      return await this.#read();
    } catch {
      return undefined;
    }
  }

  /**
   * Return the dx's project, as cached; once older than the max
   * age, it is read again in the background. Throw
   * ProjUnavailableError if it has not been read, and cannot be.
   */
  async proj(): Promise<Proj> {
    const proj = this.#proj;
    if (proj === undefined) {
      return this.#readOrThrow();
    }
    if (this.#now() - this.#readAt >= this.#maxAge && this.#mayRead()) {
      this.#read().catch(() => {});
    }
    return proj;
  }

  /**
   * Return project `projId`, as `proj()` does; undefined if it
   * is not the dx's.
   */
  async get(projId: number): Promise<Proj | undefined> {
    const proj = await this.proj();
    return proj.meta.id === projId ? proj : undefined;
  }

  /**
   * Return project `projId`, read again now: unless a read is in
   * flight, which it waits for, or one finished within the retry
   * gap. Undefined if it is not the dx's. Throw
   * ProjUnavailableError if the read fails.
   */
  async refresh(projId: number): Promise<Proj | undefined> {
    let proj: Proj;
    if (this.#proj !== undefined && this.#now() - this.#readAt < this.#retryGap && this.#reading === undefined) {
      proj = this.#proj;
    } else {
      try {
        proj = await this.#read();
      } catch (err) {
        throw new ProjUnavailableError(err);
      }
    }
    return proj.meta.id === projId ? proj : undefined;
  }

  /** Return whether a read may start: none running, gap past. */
  #mayRead(): boolean {
    return this.#reading === undefined && this.#now() - this.#triedAt >= this.#retryGap;
  }

  /**
   * Return the project, read now, or by the read in flight.
   * Throw ProjUnavailableError if it fails, or the gap is not
   * past.
   */
  async #readOrThrow(): Promise<Proj> {
    if (this.#reading === undefined && !this.#mayRead()) {
      throw new ProjUnavailableError(this.#error);
    }
    try {
      return await this.#read();
    } catch (err) {
      throw new ProjUnavailableError(err);
    }
  }

  /**
   * Return the project, read from the dx: the read in flight, or
   * a new one.
   */
  #read(): Promise<Proj> {
    this.#reading ??= (async () => {
      this.#triedAt = this.#now();
      try {
        const proj = await readProj(this.#dx);
        this.#proj = proj;
        this.#readAt = this.#now();
        this.#error = undefined;
        return proj;
      } catch (err) {
        this.#error = err;
        this.#log.warn(`could not read the project: ${err instanceof Error ? err.message : String(err)}`);
        throw err;
      } finally {
        this.#reading = undefined;
      }
    })();
    return this.#reading;
  }
}

//////////////////////////////////////////////////////////////////////////
// ProjCache
//////////////////////////////////////////////////////////////////////////

/** Options for a ProjCache; tests set them. */
export interface ProjCacheOptions {
  /** Max age, in ms, of a project before it is read again. */
  maxAge?: number;

  /** How long, in ms, after a read starts before another may. */
  retryGap?: number;

  /** The time, in ms: Date.now. */
  now?: () => number;
}

//////////////////////////////////////////////////////////////////////////
// ProjUnavailableError
//////////////////////////////////////////////////////////////////////////

/** The project could not be read, and has not been before. */
export class ProjUnavailableError extends Error {
  /** Ctor, from the read's error. */
  constructor(cause: unknown) {
    super(`project unavailable: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "ProjUnavailableError";
  }
}
