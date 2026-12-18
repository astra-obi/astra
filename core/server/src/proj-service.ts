// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Proj } from "@astra-obi/shared/proj";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import type { Dx } from "./dx.ts";
import type { Log } from "./log.ts";
import { ProjCache, type ProjCacheOptions, ProjUnavailableError } from "./proj-cache.ts";

//////////////////////////////////////////////////////////////////////////
// ProjService
//////////////////////////////////////////////////////////////////////////

/**
 * The projects Astra serves: one per dx, each read through its
 * own cache (see ProjCache), in the order the dx were given.
 *
 * A dx only says which project it reads once that project has
 * been read. So while a dx cannot be read, a project id that
 * none of the others has may be its project: asking for that id
 * throws ProjUnavailableError, not undefined, until it can be.
 *
 * If two dx read the same project, the first serves it, and the
 * second is ignored, with a warning when found at startup.
 */
export class ProjService {
  /**
   * Ctor, with each project's dx, in order; the log names each
   * by its place: "dx 2 of 3".
   */
  constructor(dxs: readonly Dx[], log: Log, opts: ProjCacheOptions = {}) {
    this.#entries = dxs.map((dx, i) => {
      const label = `dx ${i + 1} of ${dxs.length}`;
      return { label, dx, cache: new ProjCache(dx, log, { ...opts, label }) };
    });
    this.#log = log;
  }

  /**
   * Read every project, at startup. Return the ones read, in
   * order; one that cannot be read is logged, and tried again
   * when next asked for.
   */
  async load(): Promise<Proj[]> {
    const projs = await Promise.all(this.#entries.map((e) => e.cache.load()));
    const seen = new Map<number, string>();
    this.#entries.forEach((e, i) => {
      const id = projs[i]?.meta.id;
      if (id === undefined) return;
      const first = seen.get(id);
      if (first !== undefined) {
        this.#log.warn(`${e.label} reads project ${id}, as ${first} does: ignoring ${e.label}`);
      } else {
        seen.set(id, e.label);
      }
    });
    return this.#known().map((e) => e.cache.cached!);
  }

  /**
   * Return every project that can be read, in order. Projects
   * not read yet are tried first, at most once per retry gap.
   */
  async list(): Promise<Proj[]> {
    await this.#readUnknown();
    return Promise.all(this.#known().map((e) => e.cache.proj()));
  }

  /**
   * Return the first project that can be read. Throw
   * ProjUnavailableError if none can.
   */
  async first(): Promise<Proj> {
    const projs = await this.list();
    if (projs.length === 0) {
      throw new ProjUnavailableError(new Error("no project can be read"));
    }
    return projs[0];
  }

  /**
   * Return project `projId`, as cached; undefined if no dx reads
   * it. Throw ProjUnavailableError if it is not known, and some
   * project cannot be read, so may be it.
   */
  async get(projId: number): Promise<Proj | undefined> {
    let entry = this.#entry(projId);
    if (entry === undefined) {
      const unread = await this.#readUnknown();
      entry = this.#entry(projId);
      if (entry === undefined && unread > 0) {
        throw new ProjUnavailableError(new Error(`project ${projId} not found, and ${unread} cannot be read`));
      }
    }
    return entry?.cache.proj();
  }

  /**
   * Return the dx of project `projId`. Throw if it is not known:
   * call `get` first.
   */
  dx(projId: number): Dx {
    const entry = this.#entry(projId);
    if (entry === undefined) {
      throw new Error(`no project ${projId}`);
    }
    return entry.dx;
  }

  /**
   * Return the type defs, the same for every project: from the
   * first project whose can be read. Throw ProjUnavailableError
   * if none can.
   */
  async types(): Promise<TypeDefs> {
    let error: unknown;
    for (const e of this.#entries) {
      try {
        return await e.cache.types();
      } catch (err) {
        error ??= err;
      }
    }
    throw error instanceof ProjUnavailableError ? error : new ProjUnavailableError(error);
  }

  /** Return the first entry known to read project `projId`. */
  #entry(projId: number): Entry | undefined {
    return this.#entries.find((e) => e.cache.cached?.meta.id === projId);
  }

  /** Return the entries read, minus repeats of a project. */
  #known(): Entry[] {
    const seen = new Set<number>();
    return this.#entries.filter((e) => {
      const id = e.cache.cached?.meta.id;
      if (id === undefined || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  /**
   * Try to read each project not read yet, at most once per
   * retry gap. Return how many still cannot be.
   */
  async #readUnknown(): Promise<number> {
    const unknown = this.#entries.filter((e) => e.cache.cached === undefined);
    const read = await Promise.all(unknown.map((e) => e.cache.proj().then(() => true, () => false)));
    return read.filter((ok) => !ok).length;
  }

  readonly #entries: Entry[];
  readonly #log: Log;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** A project's dx, its place in the log, and its cache. */
interface Entry {
  label: string;
  dx: Dx;
  cache: ProjCache;
}
