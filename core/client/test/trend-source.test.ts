// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { TrendQuery } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import { TrendFrame } from "@astra-obi/shared/trend-frame";
import { dayOf } from "../src/time.ts";
import { daysOf, type FetchFrame, trendSeries, trendSource } from "../src/trend-source.ts";

const HOUR = 3_600_000;

/** 2026-12-17T00:00 in New York (-05:00). */
const DAY = Date.parse("2026-12-17T00:00:00-05:00");

const proj = new Proj({
  meta: { id: 7, name: "Test", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
  zones: [], spaces: [], systems: [], assets: [],
  sources: [{ id: "s.1", name: "VAV-1", type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: "sm.1" }],
  sourceMaps: [{ id: "sm.1", name: "VAV", points: [
    { id: 1, name: "ZN-T", type: "temp", addr: "AI1", kind: "num", unit: "°F", writable: false, props: {} },
    { id: 2, name: "OCC", type: "occ", addr: "BV1", kind: "bool", writable: false, props: {} },
  ] }],
});

/** Return an hourly frame for `query`, covering all of `DAY`. */
function frameOf(query: TrendQuery): TrendFrame {
  const ts = Array.from({ length: 24 }, (_, i) => DAY + i * HOUR);
  const vals = Object.fromEntries(query.pointIds.map((id) => [id, ts.map((_, i) => (i === 3 ? "na" : i))]));
  return new TrendFrame({
    start: DAY, end: DAY + 24 * HOUR, interval: "1hr", aggregate: "mean",
    ts, pointIds: query.pointIds, vals,
  });
}

/** Return a fake fetch that records each query it gets. */
function fetcher(): { fetchFrame: FetchFrame; queries: TrendQuery[] } {
  const queries: TrendQuery[] = [];
  return {
    queries,
    fetchFrame: async (q) => {
      queries.push(q);
      return frameOf(q);
    },
  };
}

describe("dayOf", () => {
  test("uses the given time zone, not UTC", () => {
    // 2026-12-18T03:00Z is still the 17th in New York
    assert.equal(dayOf(Date.parse("2026-12-18T03:00:00Z"), "America/New_York"), "2026-12-17");
    assert.equal(dayOf(Date.parse("2026-12-18T03:00:00Z"), "UTC"), "2026-12-18");
  });
});

describe("daysOf", () => {
  test("treats the end as exclusive", () => {
    const days = daysOf({ start: DAY, end: DAY + 24 * HOUR }, "America/New_York");
    assert.deepEqual(days, { startDate: "2026-12-17", endDate: "2026-12-17" });
  });

  test("a range across midnight covers two days", () => {
    const days = daysOf({ start: DAY + 23 * HOUR, end: DAY + 25 * HOUR }, "America/New_York");
    assert.deepEqual(days, { startDate: "2026-12-17", endDate: "2026-12-18" });
  });

  test("an empty range throws", () => {
    assert.throws(() => daysOf({ start: DAY, end: DAY }, "UTC"), RangeError);
  });
});

describe("trendSeries", () => {
  test("trims to the range and maps \"na\" to null", () => {
    const frame = frameOf({ pointIds: ["s.1.1"], startDate: "", endDate: "" });
    const point = proj.points("s.1")[0];
    const series = trendSeries(frame, point, { start: DAY + 2 * HOUR, end: DAY + 5 * HOUR });
    assert.deepEqual(series.ts, [DAY + 2 * HOUR, DAY + 3 * HOUR, DAY + 4 * HOUR]);
    assert.deepEqual(series.vals, [2, null, 4]);
    assert.equal(series.label, "ZN-T");
    assert.equal(series.unit, "°F");
    assert.equal(series.point, point);
  });
});

describe("trendSource", () => {
  test("makes one request for all points, by day in the project time zone", async () => {
    const { fetchFrame, queries } = fetcher();
    const series = await trendSource(fetchFrame, proj, ["s.1.2", "s.1.1"], { interval: "1hr" })
      .read({ start: DAY + 22 * HOUR, end: DAY + 24 * HOUR });
    assert.deepEqual(queries, [{
      pointIds: ["s.1.2", "s.1.1"], startDate: "2026-12-17", endDate: "2026-12-17",
      interval: "1hr", aggregate: undefined,
    }]);
    assert.deepEqual(series.map((s) => s.label), ["OCC", "ZN-T"]);
    assert.deepEqual(series[1].vals, [22, 23]);
  });

  test("requests a duplicate point once, but returns a series for each", async () => {
    const { fetchFrame, queries } = fetcher();
    const series = await trendSource(fetchFrame, proj, ["s.1.1", "s.1.1"])
      .read({ start: DAY, end: DAY + HOUR });
    assert.deepEqual(queries[0].pointIds, ["s.1.1"]);
    assert.equal(series.length, 2);
  });

  test("returns no series, without a request, for no points", async () => {
    const { fetchFrame, queries } = fetcher();
    assert.deepEqual(await trendSource(fetchFrame, proj, []).read({ start: DAY, end: DAY + HOUR }), []);
    assert.equal(queries.length, 0);
  });

  test("rejects if a point is not in the project", async () => {
    const { fetchFrame, queries } = fetcher();
    const source = trendSource(fetchFrame, proj, ["s.1.1", "s.1.9"]);
    await assert.rejects(source.read({ start: DAY, end: DAY + HOUR }), /no point "s.1.9"/);
    assert.equal(queries.length, 0);
  });

  test("passes the abort signal to the fetch", async () => {
    let got: AbortSignal | undefined;
    const source = trendSource(async (q, signal) => {
      got = signal;
      return frameOf(q);
    }, proj, ["s.1.1"]);
    const abort = new AbortController();
    await source.read({ start: DAY, end: DAY + HOUR }, abort.signal);
    assert.equal(got, abort.signal);
  });
});
