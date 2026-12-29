// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Dx } from "../src/dx.ts";
import type { Log } from "../src/log.ts";
import { ProjCache, ProjUnavailableError } from "../src/proj-cache.ts";

/**
 * A dx serving project 7 at `version`, named for it: "v1", ...;
 * counting its reads; with `down`, each read fails.
 */
class FakeDx {
  version = "1";
  down = false;

  /** Reads of the metadata: checks, and full reads. */
  metas = 0;

  /** Full reads of the project: of its block model. */
  reads = 0;

  /** Reads of the type defs. */
  typeReads = 0;

  async projMeta() {
    this.metas++;
    this.#fail();
    return { id: 7, name: `v${this.version}`, version: this.version, city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" };
  }

  zones = async () => {
    this.reads++;
    this.#fail();
    return [];
  };
  spaces = async () => [];
  systems = async () => [];
  assets = async () => [];
  sources = async () => [];
  sourceMaps = async () => [];

  typeDefs = async () => {
    this.typeReads++;
    this.#fail();
    return { n: this.typeReads };
  };

  #fail() {
    if (this.down) {
      throw new Error("dx down");
    }
  }
}

/** Return once what is in flight has run: a background read. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Return a cache of a FakeDx, on a clock the test sets. */
function cache(opts: { down?: boolean } = {}) {
  const dx = new FakeDx();
  dx.down = opts.down ?? false;
  const t = { now: 0 };
  const log = { warn: () => {} } as unknown as Log;
  const projs = new ProjCache(dx as unknown as Dx, log, {
    projMaxAge: 1000,
    typesMaxAge: 5000,
    retryGap: 100,
    now: () => t.now,
  });
  return { dx, t, projs };
}

describe("ProjCache", () => {
  test("reads once, then serves that until its max age", async () => {
    const { dx, t, projs } = cache();
    assert.equal((await projs.load())?.meta.name, "v1");
    t.now = 999;
    assert.equal((await projs.proj()).meta.name, "v1");
    assert.deepEqual([dx.metas, dx.reads, dx.typeReads], [1, 1, 1]);
  });

  test("once older than its max age, is checked: unchanged, it is kept", async () => {
    const { dx, t, projs } = cache();
    const proj = await projs.load();
    t.now = 1000;
    assert.equal(await projs.proj(), proj);
    await settle();
    assert.equal(await projs.proj(), proj);
    assert.deepEqual([dx.metas, dx.reads, dx.typeReads], [2, 1, 1]);

    // checked, so not again until its max age from then
    t.now = 1999;
    await projs.proj();
    await settle();
    assert.equal(dx.metas, 2);
  });

  test("a changed version reads it, and the type defs, again", async () => {
    const { dx, t, projs } = cache();
    await projs.load();
    dx.version = "2";
    t.now = 1000;
    assert.equal((await projs.proj()).meta.name, "v1");
    await settle();
    assert.equal((await projs.proj()).meta.name, "v2");
    assert.deepEqual(await projs.types(), { n: 2 });
    assert.deepEqual([dx.metas, dx.reads, dx.typeReads], [2, 2, 2]);
  });

  test("callers at once share one read", async () => {
    const { dx, projs } = cache();
    const all = await Promise.all([projs.proj(), projs.proj(), projs.proj(), projs.types()]);
    assert.deepEqual([dx.metas, dx.reads, dx.typeReads], [1, 1, 1]);
    assert.equal(all[0], all[2]);
  });

  test("cached is undefined until the project is read", async () => {
    const { projs } = cache();
    assert.equal(projs.cached, undefined);
    const proj = await projs.proj();
    assert.equal(projs.cached, proj);
  });

  test("never read: unavailable, and tried again only after the gap", async () => {
    const { dx, t, projs } = cache({ down: true });
    assert.equal(await projs.load(), undefined);
    await assert.rejects(projs.proj(), ProjUnavailableError);
    await assert.rejects(projs.types(), ProjUnavailableError);
    assert.deepEqual([dx.metas, dx.typeReads], [1, 1]);
    dx.down = false;
    t.now = 100;
    assert.equal((await projs.proj()).meta.name, "v1");
    assert.deepEqual(await projs.types(), { n: 2 });
  });

  test("a failed check keeps the last good one", async () => {
    const { dx, t, projs } = cache();
    const proj = await projs.load();
    dx.down = true;
    t.now = 1000;
    assert.equal(await projs.proj(), proj);
    await settle();
    assert.equal(await projs.proj(), proj);
    assert.equal(dx.metas, 2);
  });

  test("type defs are served until their max age, then read again", async () => {
    const { dx, t, projs } = cache();
    await projs.load();
    t.now = 4999;
    assert.deepEqual(await projs.types(), { n: 1 });
    t.now = 5000;
    assert.deepEqual(await projs.types(), { n: 1 });
    await settle();
    assert.deepEqual(await projs.types(), { n: 2 });
    assert.equal(dx.reads, 1);
  });
});
