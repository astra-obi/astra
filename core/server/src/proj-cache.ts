// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Proj } from "@astra-obi/shared/proj";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import type { Dx } from "./dx.ts";
import type { Log } from "./log.ts";
import { readProj } from "./read-proj.ts";

/** How old the project may get before it is checked: 5 min. */
const PROJ_MAX_AGE = 5 * 60 * 1000;

/** How old the type defs may get before they are read: 1 day. */
const TYPES_MAX_AGE = 24 * 60 * 60 * 1000;

/** How long after a read starts before another may: 30 s. */
const RETRY_GAP = 30 * 1000;

//////////////////////////////////////////////////////////////////////////
// ProjCache
//////////////////////////////////////////////////////////////////////////

/**
 * A project and its type defs, as last read from its dx; one
 * for each project in the ProjService.
 *
 * Once 5 minutes old, the project is checked: only its metadata
 * is read, and only if its version has changed is the rest read
 * again, with the type defs. Those are not versioned, so are
 * also read again once a day.
 */
export class ProjCache {
  readonly #dx: Dx;
  readonly #proj: Cached<Proj>;
  readonly #types: Cached<TypeDefs>;

  /** Ctor, reading from `dx`, and logging failures to `log`. */
  constructor(dx: Dx, log: Log, opts: ProjCacheOptions = {}) {
    this.#dx = dx;
    const retryGap = opts.retryGap ?? RETRY_GAP;
    const now = opts.now ?? Date.now;
    const of = opts.label === undefined ? "" : ` (${opts.label})`;
    this.#proj = new Cached({
      what: `the project${of}`,
      read: () => this.#readProj(),
      maxAge: opts.projMaxAge ?? PROJ_MAX_AGE,
      log, retryGap, now,
    });
    this.#types = new Cached({
      what: `the type defs${of}`,
      read: () => dx.typeDefs(),
      maxAge: opts.typesMaxAge ?? TYPES_MAX_AGE,
      log, retryGap, now,
    });
  }

  /**
   * Read the project and type defs, at startup. Return the
   * project, or undefined if it cannot be read: that is logged,
   * and the next ask tries again.
   */
  async load(): Promise<Proj | undefined> {
    try {
      return await this.#proj.read();
    } catch {
      return undefined;
    }
  }

  /**
   * Return the dx's project, as cached; once older than its max
   * age, it is checked in the background. Throw
   * ProjUnavailableError if it has not been read, and cannot be.
   */
  proj(): Promise<Proj> {
    return this.#proj.get();
  }

  /** The project, if it has been read; undefined until then. */
  get cached(): Proj | undefined {
    return this.#proj.value;
  }

  /**
   * Return the type defs, as cached; once older than their max
   * age, they are read again in the background. Throw
   * ProjUnavailableError if they have not been read, and cannot
   * be.
   */
  types(): Promise<TypeDefs> {
    return this.#types.get();
  }

  /**
   * Return the project: the cached one if its version is
   * unchanged; else read again, with the type defs, so a new
   * prop comes with its def. The metadata is read first, so a
   * change during the read shows as a new version next time.
   */
  async #readProj(): Promise<Proj> {
    const cur = this.#proj.value;
    const meta = await this.#dx.projMeta();
    if (cur !== undefined && meta.version === cur.meta.version) {
      return cur;
    }
    const [proj] = await Promise.all([
      readProj(this.#dx, meta),
      this.#types.read().catch(() => undefined),
    ]);
    return proj;
  }
}

//////////////////////////////////////////////////////////////////////////
// ProjCacheOptions
//////////////////////////////////////////////////////////////////////////

/** Options for a ProjCache; tests set them. */
export interface ProjCacheOptions {
  /** Max age, in ms, of the project before it is checked. */
  projMaxAge?: number;

  /** Max age, in ms, of the type defs before they are read. */
  typesMaxAge?: number;

  /** How long, in ms, after a read starts before another may. */
  retryGap?: number;

  /** The time, in ms: Date.now. */
  now?: () => number;

  /** Which dx it reads, in the log: "dx 2 of 3". */
  label?: string;
}

//////////////////////////////////////////////////////////////////////////
// Cached
//////////////////////////////////////////////////////////////////////////

/**
 * A value, as last read: served while read again in the
 * background once older than its max age; one read at a time,
 * shared by every caller; after a failure, the last good value.
 */
class Cached<T> {
  readonly #what: string;
  readonly #readValue: () => Promise<T>;
  readonly #log: Log;
  readonly #maxAge: number;
  readonly #retryGap: number;
  readonly #now: () => number;

  /** The value, once read. */
  #value: T | undefined;

  /** When the last good read finished. */
  #readAt = -Infinity;

  /** When the last read started. */
  #triedAt = -Infinity;

  /** Why the last read failed, if it did. */
  #error: unknown;

  /** The read in flight, which every caller shares. */
  #reading: Promise<T> | undefined;

  /** Ctor; `what` names the value in the log. */
  constructor(opts: {
    what: string;
    read: () => Promise<T>;
    log: Log;
    maxAge: number;
    retryGap: number;
    now: () => number;
  }) {
    this.#what = opts.what;
    this.#readValue = opts.read;
    this.#log = opts.log;
    this.#maxAge = opts.maxAge;
    this.#retryGap = opts.retryGap;
    this.#now = opts.now;
  }

  /** The value, once read; undefined until then. */
  get value(): T | undefined {
    return this.#value;
  }

  /**
   * Return the value, as cached; once older than the max age,
   * it is read again in the background. Throw
   * ProjUnavailableError if it has not been read, and cannot be.
   */
  async get(): Promise<T> {
    const value = this.#value;
    if (value === undefined) {
      return this.#readOrThrow();
    }
    if (this.#now() - this.#readAt >= this.#maxAge && this.#mayRead()) {
      this.read().catch(() => {});
    }
    return value;
  }

  /**
   * Return the value, read now: the read in flight, or a new
   * one, whatever the gap.
   */
  read(): Promise<T> {
    this.#reading ??= (async () => {
      this.#triedAt = this.#now();
      try {
        const value = await this.#readValue();
        this.#value = value;
        this.#readAt = this.#now();
        this.#error = undefined;
        return value;
      } catch (err) {
        this.#error = err;
        this.#log.warn(`could not read ${this.#what}: ${err instanceof Error ? err.message : String(err)}`);
        throw err;
      } finally {
        this.#reading = undefined;
      }
    })();
    return this.#reading;
  }

  /** Return whether a read may start: none running, gap past. */
  #mayRead(): boolean {
    return this.#reading === undefined && this.#now() - this.#triedAt >= this.#retryGap;
  }

  /**
   * Return the value, read now, or by the read in flight. Throw
   * ProjUnavailableError if it fails, or the gap is not past.
   */
  async #readOrThrow(): Promise<T> {
    if (this.#reading === undefined && !this.#mayRead()) {
      throw new ProjUnavailableError(this.#error);
    }
    try {
      return await this.read();
    } catch (err) {
      throw new ProjUnavailableError(err);
    }
  }
}

//////////////////////////////////////////////////////////////////////////
// ProjUnavailableError
//////////////////////////////////////////////////////////////////////////

/**
 * The project, or its type defs, could not be read, and have
 * not been before.
 */
export class ProjUnavailableError extends Error {
  /** Ctor, from the read's error. */
  constructor(cause: unknown) {
    super(`project unavailable: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "ProjUnavailableError";
  }
}
