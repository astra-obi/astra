// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset, SourceMapPoint, Space, TrendQuery } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import { TrendFrame } from "@astra-obi/shared/trend-frame";
import type { Log } from "@astra-obi/server/log";
import type { AppServerContext } from "@astra-obi/server/app-server-context";
import type { AppDef } from "@astra-obi/server/app-def";
import { type Rollup, roomsOf } from "../src/client/comfort.ts";
import ComfortServer from "../src/server/comfort-server.ts";
import { RollupCache } from "../src/server/rollup-cache.ts";
import { addDays, dateIn, type RoomTallies, rollupOf, tally, tallyPoints } from "../src/server/rollup.ts";

//////////////////////////////////////////////////////////////////////////
// Fixtures
//////////////////////////////////////////////////////////////////////////

/** Return space `id`, named `name`, inside `parent`, fed by `fedBy`. */
function space(id: string, name: string, parent?: string, fedBy: string[] = []): Space {
  return {
    id, name, type: "room", parentSpaceId: parent, parentZoneIds: [], containsAssetIds: [],
    fedByAssetIds: fedBy, fedBySystemIds: [], props: {},
  };
}

/** Return VAV `id`, with source `s.{id}`. */
function vav(id: string): Asset {
  return {
    id, name: id.toUpperCase(), type: "mech.vav",
      parentZoneIds: [], parentSystemIds: [], fedByAssetIds: [], fedBySystemIds: [],
    sourceIds: [`s.${id}`], props: {},
  };
}

/** Return map point `id` of type `type`. */
function point(id: number, type: string, more: Partial<SourceMapPoint> = {}): SourceMapPoint {
  return { id, name: type, type, addr: `av.${id}`, kind: "num", unit: "°F", writable: false, props: {}, ...more };
}

/** An occupancy point, an enum: 1 Occupied, 2 Unoccupied. */
const OCC = point(5, "occ_mode_sensor", {
  kind: "enum", unit: undefined, enumStates: [{ val: 1, name: "Occupied" }, { val: 2, name: "Unoccupied" }],
});

/**
 * A building in New York with two floors: Room 201, whose VAV
 * has an occupancy point; Room 202, whose VAV has none; Room
 * 101, whose VAV has a temperature but no setpoint; and, with
 * `more`, that many more rooms on Floor 1 like Room 201.
 */
function proj(more = 0): Proj {
  const extra = Array.from({ length: more }, (_, i) => `x${i}`);
  return new Proj({
    meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [],
    spaces: [
      space("sp.1", "HQ"),
      space("sp.2", "Floor 2", "sp.1"),
      space("sp.3", "Floor 1", "sp.1"),
      space("sp.201", "Room 201", "sp.2", ["v1"]),
      space("sp.202", "Room 202", "sp.2", ["v2"]),
      space("sp.101", "Room 101", "sp.3", ["v3"]),
      ...extra.map((id) => space(`sp.${id}`, `Room ${id}`, "sp.3", [id])),
    ],
    systems: [],
    assets: [vav("v1"), vav("v2"), vav("v3"), ...extra.map(vav)],
    sources: [["v1", "sm.1"], ["v2", "sm.2"], ["v3", "sm.3"], ...extra.map((id) => [id, "sm.1"])].map(([id, sm]) => ({
      id: `s.${id}`, name: id, type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: sm,
    })),
    sourceMaps: [
      { id: "sm.1", name: "VAV", points: [point(1, "zone_air_temp_sensor"), point(2, "zone_air_temp_setpoint"), point(3, "zone_air_temp_setpoint"), OCC] },
      { id: "sm.2", name: "VAV", points: [point(1, "zone_air_temp_sensor"), point(2, "zone_air_temp_setpoint"), point(3, "zone_air_temp_setpoint")] },
      { id: "sm.3", name: "VAV", points: [point(1, "zone_air_temp_sensor")] },
    ],
  });
}

/** Return the time `iso`, in ms since the epoch. */
function at(iso: string): number {
  return Date.parse(iso);
}

/**
 * Return a frame of `rows`: at each time, the vals of points
 * `pointIds`, in order.
 */
function frame(pointIds: string[], rows: [string, ...(number | null)[]][]): TrendFrame {
  const vals = Object.fromEntries(pointIds.map((id, i) => [id, rows.map((r) => r[i + 1] as number | null)]));
  const ts = rows.map((r) => at(r[0]));
  return new TrendFrame({ start: ts[0], end: ts.at(-1)!, interval: "15min", aggregate: "mean", ts, pointIds, vals });
}

/** Return the tallies of `proj()`'s rooms from `f`. */
function tallies(f: TrendFrame): RoomTallies {
  const into: RoomTallies = new Map();
  tally(roomsOf(proj()), f, "New_York", into);
  return into;
}

/** A log that keeps nothing. */
const log = { info: () => {}, warn: () => {}, err: () => {} } as unknown as Log;

/** Room 201's points: temp, two setpoints, occupancy. */
const R201 = ["s.v1.1", "s.v1.2", "s.v1.3", "s.v1.5"];

/** Room 202's points: temp, two setpoints. */
const R202 = ["s.v2.1", "s.v2.2", "s.v2.3"];

//////////////////////////////////////////////////////////////////////////
// Tally
//////////////////////////////////////////////////////////////////////////

describe("tally", () => {
  test("a room's points are its temperature, setpoints, and occupancy; none without a setpoint", () => {
    const [r101, r201, r202] = roomsOf(proj());
    assert.deepEqual(tallyPoints(r201), R201);
    assert.deepEqual(tallyPoints(r202), R202);
    assert.deepEqual(tallyPoints(r101), []);
  });

  test("a sample counts while the room is occupied, and is in range within its setpoints", () => {
    const t = tallies(frame(R201, [
      ["2026-12-18T12:00:00-05:00", 72, 70, 74, 1],
      ["2026-12-18T12:15:00-05:00", 76, 70, 74, 1],
      ["2026-12-18T12:30:00-05:00", 76, 70, 74, 2],
    ]));
    assert.deepEqual(t.get("sp.201")?.get("2026-12-18"), { inRange: 1, counted: 2 });
  });

  test("without an occupancy point, weekdays from 7 to 6 count", () => {
    const t = tallies(frame(R202, [
      ["2026-12-18T06:45:00-05:00", 72, 70, 74],
      ["2026-12-18T07:00:00-05:00", 72, 70, 74],
      ["2026-12-18T17:45:00-05:00", 76, 70, 74],
      ["2026-12-18T18:00:00-05:00", 72, 70, 74],
      ["2026-12-19T12:00:00-05:00", 72, 70, 74],
    ]));
    assert.deepEqual(t.get("sp.202")?.get("2026-12-18"), { inRange: 1, counted: 2 });
    assert.equal(t.get("sp.202")?.get("2026-12-19"), undefined);
  });

  test("an occupancy point with no value then falls back to the hours", () => {
    const t = tallies(frame(R201, [
      ["2026-12-18T05:00:00-05:00", 72, 70, 74, null],
      ["2026-12-18T12:00:00-05:00", 72, 70, 74, null],
    ]));
    assert.deepEqual(t.get("sp.201")?.get("2026-12-18"), { inRange: 1, counted: 1 });
  });

  test("an occupancy value that is none of its states falls back to the hours", () => {
    const t = tallies(frame(R201, [
      ["2026-12-18T05:00:00-05:00", 72, 70, 74, 0],
      ["2026-12-18T12:00:00-05:00", 72, 70, 74, 0],
    ]));
    assert.deepEqual(t.get("sp.201")?.get("2026-12-18"), { inRange: 1, counted: 1 });
  });

  test("an occupancy sample between states rounds to the nearest", () => {
    const t = tallies(frame(R201, [
      ["2026-12-18T12:00:00-05:00", 72, 70, 74, 1.4],
      ["2026-12-18T12:15:00-05:00", 72, 70, 74, 1.6],
    ]));
    assert.deepEqual(t.get("sp.201")?.get("2026-12-18"), { inRange: 1, counted: 1 });
  });

  test("a sample with no temperature, or no setpoint, does not count", () => {
    const t = tallies(frame(R201, [
      ["2026-12-18T12:00:00-05:00", null, 70, 74, 1],
      ["2026-12-18T12:15:00-05:00", 72, null, null, 1],
      ["2026-12-18T12:30:00-05:00", 72, 70, 74, 1],
    ]));
    assert.deepEqual(t.get("sp.201")?.get("2026-12-18"), { inRange: 1, counted: 1 });
  });

  test("days run midnight to midnight in the project's time zone", () => {
    const t = tallies(frame(R201, [
      ["2026-12-18T23:45:00-05:00", 72, 70, 74, 1],
      ["2026-12-19T00:00:00-05:00", 72, 70, 74, 1],
    ]));
    assert.deepEqual(t.get("sp.201")?.get("2026-12-18"), { inRange: 1, counted: 1 });
    assert.deepEqual(t.get("sp.201")?.get("2026-12-19"), { inRange: 1, counted: 1 });
  });

  test("a room whose points the frame lacks is not tallied", () => {
    const t = tallies(frame(R201, [["2026-12-18T12:00:00-05:00", 72, 70, 74, 1]]));
    assert.equal(t.get("sp.202"), undefined);
  });
});

//////////////////////////////////////////////////////////////////////////
// Rollup
//////////////////////////////////////////////////////////////////////////

describe("rollup", () => {
  /** The days before 2026-12-21, oldest first. */
  const days = Array.from({ length: 7 }, (_, i) => addDays("2026-12-21", i - 7));

  test("sums every room's samples, so each counts the same", () => {
    const t: Record<string, Record<string, [number, number]>> = {
      "sp.201": { "2026-12-21": [3, 4], "2026-12-18": [1, 4] },
      "sp.202": { "2026-12-21": [0, 0], "2026-12-18": [4, 4] },
    };
    const tallyOf = (id: string, date: string) => {
      const n = t[id]?.[date];
      return n === undefined ? undefined : { inRange: n[0], counted: n[1] };
    };
    const r = rollupOf(roomsOf(proj()), tallyOf, "2026-12-21", days, 5);
    assert.deepEqual(r.today, { date: "2026-12-21", inRange: 3, counted: 4, pct: 75 });
    assert.deepEqual(r.days.map((d) => d.pct), [null, null, null, null, 62.5, null, null]);
    assert.deepEqual(r.week, { inRange: 5, counted: 8, pct: 62.5 });
    assert.equal(r.at, 5);
  });

  test("scores each floor of the rooms by its own rooms, by name", () => {
    const tallyOf = (id: string) => (id === "sp.201" ? { inRange: 1, counted: 2 } : undefined);
    const r = rollupOf(roomsOf(proj()), tallyOf, "2026-12-21", days, 0);
    assert.deepEqual(r.floors.map((f) => [f.name, f.today.pct, f.week.pct]), [
      ["Floor 1", null, null],
      ["Floor 2", 50, 50],
    ]);
  });

  test("dates move across months and years, in the project's time zone", () => {
    assert.equal(addDays("2026-01-01", -1), "2025-12-31");
    assert.equal(addDays("2026-02-28", 1), "2026-03-01");
    assert.equal(dateIn("New_York", at("2026-12-21T03:00:00Z")), "2026-12-20");
  });
});

//////////////////////////////////////////////////////////////////////////
// RollupCache
//////////////////////////////////////////////////////////////////////////

/**
 * A trend reader that answers every query with every point at
 * 72 °F, in range, at noon on its start date, and keeps the
 * queries; it fails while `fail` is set.
 */
function reader() {
  const r = {
    queries: [] as TrendQuery[],
    fail: false,
    read: async (q: TrendQuery) => {
      r.queries.push(q);
      if (r.fail) {
        throw new Error("trends down");
      }
      return frame(q.pointIds, [[`${q.startDate}T12:00:00-05:00`, ...q.pointIds.map((id) => (id.endsWith(".5") ? 1 : id.endsWith(".1") ? 72 : id.endsWith(".2") ? 70 : 74))]]);
    },
  };
  return r;
}

/** A clock, at `iso` until moved. */
function clock(iso: string) {
  const c = { ms: at(iso), now: () => c.ms, move: (min: number) => { c.ms += min * 60 * 1000; } };
  return c;
}

describe("RollupCache", () => {
  test("reads today and the 7 days before, at 15 minutes, once for everyone asking", async () => {
    const c = clock("2026-12-21T15:00:00-05:00");
    const r = reader();
    const cache = new RollupCache(log, { now: c.now });
    const rooms = roomsOf(proj());
    const [a, b] = await Promise.all([cache.rollup(proj(), rooms, r.read), cache.rollup(proj(), rooms, r.read)]);
    assert.deepEqual(a, b);
    assert.deepEqual(r.queries.map((q) => [q.startDate, q.endDate, q.interval]), [
      ["2026-12-21", "2026-12-21", "15min"],
      ["2026-12-14", "2026-12-20", "15min"],
    ]);
    assert.deepEqual(r.queries[0].pointIds, [...R201, ...R202]);
    assert.equal(a.today.pct, 100);
    assert.equal(a.days[0].date, "2026-12-14");
  });

  test("today is read again after an hour, in the background, and the 7 days after a day", async () => {
    const c = clock("2026-12-21T09:00:00-05:00");
    const r = reader();
    const cache = new RollupCache(log, { now: c.now });
    const rooms = roomsOf(proj());
    const first = await cache.rollup(proj(), rooms, r.read);
    c.move(30);
    await cache.rollup(proj(), rooms, r.read);
    assert.equal(r.queries.length, 2);
    c.move(31);
    const stale = await cache.rollup(proj(), rooms, r.read);
    assert.equal(stale.at, first.at);
    assert.deepEqual(r.queries.slice(2).map((q) => q.startDate), ["2026-12-21"]);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal((await cache.rollup(proj(), rooms, r.read)).at, c.ms);
  });

  test("a new day is read at once", async () => {
    const c = clock("2026-12-21T23:50:00-05:00");
    const r = reader();
    const cache = new RollupCache(log, { now: c.now });
    const rooms = roomsOf(proj());
    await cache.rollup(proj(), rooms, r.read);
    c.move(20);
    const next = await cache.rollup(proj(), rooms, r.read);
    assert.equal(next.today.date, "2026-12-22");
    assert.equal(next.days[6].date, "2026-12-21");
    assert.equal(r.queries.length, 4);
  });

  test("after a failed read, none is tried again until the retry gap has passed", async () => {
    const c = clock("2026-12-21T12:00:00-05:00");
    const r = reader();
    r.fail = true;
    const cache = new RollupCache(log, { now: c.now, retryGap: 30_000 });
    const rooms = roomsOf(proj());
    await assert.rejects(cache.rollup(proj(), rooms, r.read), /trends down/);
    await assert.rejects(cache.rollup(proj(), rooms, r.read), /trends down/);
    assert.equal(r.queries.length, 2);
    r.fail = false;
    c.move(1);
    assert.equal((await cache.rollup(proj(), rooms, r.read)).today.pct, 100);
  });

  test("rooms are read in groups of at most 100 points, each room in one group", async () => {
    const c = clock("2026-12-21T12:00:00-05:00");
    const r = reader();
    const big = proj(40);
    await new RollupCache(log, { now: c.now }).rollup(big, roomsOf(big), r.read);
    const today = r.queries.filter((q) => q.startDate === "2026-12-21");
    assert.deepEqual(today.map((q) => q.pointIds.length), [99, 68]);
  });
});

//////////////////////////////////////////////////////////////////////////
// ComfortServer
//////////////////////////////////////////////////////////////////////////

/** Return the response of Comfort's rollup route to `query`, its trends from `r`. */
async function getRollup(query: string, r = reader()): Promise<Response> {
  const server = new ComfortServer({ id: "comfort" } as AppDef, log);
  const route = server.routes()[0];
  const cx = { log, proj: async () => proj(), trends: r.read, vals: async () => [] } as unknown as AppServerContext;
  return route.handler(new Request(`http://astra.test/app/comfort/proj/1/rollup${query}`), {}, cx);
}

describe("ComfortServer", () => {
  test("answers with the rollup of every room, or of the rooms in a space", async () => {
    const all = (await (await getRollup("")).json()) as Rollup;
    assert.deepEqual(all.floors.map((f) => f.name), ["Floor 1", "Floor 2"]);
    const floor = (await (await getRollup("?space=sp.2")).json()) as Rollup;
    assert.deepEqual(floor.floors.map((f) => f.name), ["Floor 2"]);
    const room = (await (await getRollup("?space=sp.202")).json()) as Rollup;
    assert.deepEqual(room.floors.map((f) => f.name), ["Floor 2"]);
  });

  test("a space that is not there is a 404, and trends that can't be read a 503", async () => {
    assert.equal((await getRollup("?space=sp.9")).status, 404);
    const r = reader();
    r.fail = true;
    const res = await getRollup("", r);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: "unavailable" });
  });
});
