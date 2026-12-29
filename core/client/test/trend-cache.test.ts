// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { TrendQuery } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import { TrendFrame } from "@astra-obi/shared/trend-frame";
import { TrendCache, type TrendCacheOpts } from "../src/trend-cache.ts";

/** Noon on 2026-12-17 in New York, used as "now". */
const NOW = Date.parse("2026-12-17T12:00:00-05:00");

/** Return an empty project with id `id`, in New York. */
function proj(id: number): Proj {
  return new Proj({
    meta: { id, name: "Test", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [], spaces: [], systems: [], assets: [], sources: [], sourceMaps: [],
  });
}

/** Return an empty frame for `query`. */
function frameOf(query: TrendQuery): TrendFrame {
  const vals = Object.fromEntries(query.pointIds.map((id) => [id, []]));
  return new TrendFrame({
    start: 0, end: 0, interval: "1hr", aggregate: "mean",
    ts: [], pointIds: query.pointIds, vals,
  });
}

/**
 * Return a cache with a fake clock and fetch, plus the queries
 * it has fetched. Set `fail` to make the next fetch fail.
 */
function setup(opts: TrendCacheOpts = {}) {
  const t = { now: NOW, fail: false, queries: [] as TrendQuery[] };
  const cache = new TrendCache(async (q) => {
    t.queries.push(q);
    if (t.fail) {
      t.fail = false;
      throw new Error("fetch failed");
    }
    return frameOf(q);
  }, { now: () => t.now, ...opts });
  return { cache, t };
}

/** A query for past days, which never expires. */
const PAST: TrendQuery = { pointIds: ["s.1.1", "s.1.2"], startDate: "2026-12-10", endDate: "2026-12-16" };

/** A query that includes today, which expires. */
const TODAY: TrendQuery = { pointIds: ["s.1.1"], startDate: "2026-12-17", endDate: "2026-12-17" };

describe("TrendCache", () => {
  test("reads the same trends again from the cache", async () => {
    const { cache, t } = setup();
    const a = await cache.read(proj(1), PAST);
    const b = await cache.read(proj(1), PAST);
    assert.equal(a, b);
    assert.equal(t.queries.length, 1);
  });

  test("shares one request between reads at the same time", async () => {
    const { cache, t } = setup();
    const [a, b] = await Promise.all([cache.read(proj(1), PAST), cache.read(proj(1), PAST)]);
    assert.equal(a, b);
    assert.equal(t.queries.length, 1);
  });

  test("ignores point order and duplicates", async () => {
    const { cache, t } = setup();
    await cache.read(proj(1), PAST);
    await cache.read(proj(1), { ...PAST, pointIds: ["s.1.2", "s.1.1", "s.1.2"] });
    assert.equal(t.queries.length, 1);
  });

  test("caches other days, interval, or project separately", async () => {
    const { cache, t } = setup();
    await cache.read(proj(1), PAST);
    await cache.read(proj(1), { ...PAST, startDate: "2026-12-09" });
    await cache.read(proj(1), { ...PAST, interval: "1hr" });
    await cache.read(proj(2), PAST);
    assert.equal(t.queries.length, 4);
  });

  test("keeps past days, however old", async () => {
    const { cache, t } = setup();
    await cache.read(proj(1), PAST);
    t.now += 24 * 3_600_000;
    await cache.read(proj(1), PAST);
    assert.equal(t.queries.length, 1);
  });

  test("expires trends that include today", async () => {
    const { cache, t } = setup({ liveMaxAge: 60_000 });
    await cache.read(proj(1), TODAY);
    t.now += 59_000;
    await cache.read(proj(1), TODAY);
    assert.equal(t.queries.length, 1);
    t.now += 2_000;
    await cache.read(proj(1), TODAY);
    assert.equal(t.queries.length, 2);
  });

  test("drops the least recently used once full", async () => {
    const { cache, t } = setup({ size: 2 });
    const a = { ...PAST, startDate: "2026-12-01" };
    const b = { ...PAST, startDate: "2026-12-02" };
    const c = { ...PAST, startDate: "2026-12-03" };
    await cache.read(proj(1), a);
    await cache.read(proj(1), b);
    await cache.read(proj(1), a);   // a is now the most recent
    await cache.read(proj(1), c);   // so b is dropped
    assert.equal(cache.size, 2);
    await cache.read(proj(1), a);
    assert.equal(t.queries.length, 3);
    await cache.read(proj(1), b);
    assert.equal(t.queries.length, 4);
  });

  test("drops a failed request, so the next read tries again", async () => {
    const { cache, t } = setup();
    t.fail = true;
    await assert.rejects(cache.read(proj(1), PAST), /fetch failed/);
    assert.equal(cache.size, 0);
    await cache.read(proj(1), PAST);
    assert.equal(t.queries.length, 2);
  });

  test("an aborted read rejects, but the request still fills the cache", async () => {
    const { cache, t } = setup();
    const abort = new AbortController();
    const read = cache.read(proj(1), PAST, abort.signal);
    abort.abort(new Error("page hidden"));
    await assert.rejects(read, /page hidden/);
    await cache.read(proj(1), PAST);
    assert.equal(t.queries.length, 1);
  });

  test("a read already aborted rejects without a request", async () => {
    const { cache, t } = setup();
    await assert.rejects(cache.read(proj(1), PAST, AbortSignal.abort(new Error("gone"))), /gone/);
    assert.equal(t.queries.length, 0);
  });
});
