// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Dx } from "../src/dx.ts";
import type { Log } from "../src/log.ts";
import { ProjCache, ProjUnavailableError } from "../src/proj-cache.ts";

/**
 * A dx serving project 7, named by how many reads there have
 * been: "v1", "v2", ...; with `down`, each read fails.
 */
class FakeDx {
  reads = 0;
  down = false;

  async projMeta() {
    this.reads++;
    if (this.down) {
      throw new Error("dx down");
    }
    return { id: 7, name: `v${this.reads}`, city: "", tz: "New_York", currency: "USD" };
  }

  zones = async () => [];
  spaces = async () => [];
  assets = async () => [];
  sources = async () => [];
  sourceMaps = async () => [];
}

/** Return once what is in flight has run: a background read. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Return a cache of a FakeDx, on a clock the test sets. */
function cache(opts: { down?: boolean } = {}) {
  const dx = new FakeDx();
  dx.down = opts.down ?? false;
  const t = { now: 0 };
  const log = { warn: () => {} } as unknown as Log;
  const projs = new ProjCache(dx as unknown as Dx, log, { maxAge: 1000, retryGap: 100, now: () => t.now });
  return { dx, t, projs };
}

describe("ProjCache", () => {
  test("reads once, then serves that until its max age", async () => {
    const { dx, t, projs } = cache();
    assert.equal((await projs.load())?.meta.name, "v1");
    t.now = 999;
    assert.equal((await projs.proj()).meta.name, "v1");
    assert.equal(dx.reads, 1);
  });

  test("once older than its max age, serves it while reading again", async () => {
    const { dx, t, projs } = cache();
    await projs.load();
    t.now = 1000;
    assert.equal((await projs.proj()).meta.name, "v1");
    await settle();
    assert.equal((await projs.proj()).meta.name, "v2");
    assert.equal(dx.reads, 2);
  });

  test("callers at once share one read", async () => {
    const { dx, projs } = cache();
    const all = await Promise.all([projs.proj(), projs.proj(), projs.get(7)]);
    assert.equal(dx.reads, 1);
    assert.equal(all[0], all[2]);
  });

  test("by id: another project is undefined", async () => {
    const { projs } = cache();
    assert.equal((await projs.get(7))?.meta.id, 7);
    assert.equal(await projs.get(8), undefined);
    assert.equal(await projs.refresh(8), undefined);
  });

  test("never read: unavailable, and tried again only after the gap", async () => {
    const { dx, t, projs } = cache({ down: true });
    assert.equal(await projs.load(), undefined);
    await assert.rejects(projs.proj(), ProjUnavailableError);
    assert.equal(dx.reads, 1);
    dx.down = false;
    t.now = 100;
    assert.equal((await projs.proj()).meta.name, "v2");
  });

  test("a failed read again keeps the last good one", async () => {
    const { dx, t, projs } = cache();
    await projs.load();
    dx.down = true;
    t.now = 1000;
    assert.equal((await projs.proj()).meta.name, "v1");
    await settle();
    assert.equal((await projs.proj()).meta.name, "v1");
    assert.equal(dx.reads, 2);
  });

  test("refresh reads now, but not again within the gap", async () => {
    const { dx, t, projs } = cache();
    await projs.load();
    t.now = 100;
    assert.equal((await projs.refresh(7))?.meta.name, "v2");
    t.now = 150;
    assert.equal((await projs.refresh(7))?.meta.name, "v2");
    assert.equal(dx.reads, 2);
  });

  test("a failed refresh is unavailable", async () => {
    const { dx, t, projs } = cache();
    await projs.load();
    dx.down = true;
    t.now = 100;
    await assert.rejects(projs.refresh(7), ProjUnavailableError);
  });
});
