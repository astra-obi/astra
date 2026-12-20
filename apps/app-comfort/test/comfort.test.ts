// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset, PointVal, SourceMapPoint, Space } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import { issuesOf, rank, readingOf, roomsOf, tempState } from "../src/client/comfort.ts";

//////////////////////////////////////////////////////////////////////////
// Fixtures
//////////////////////////////////////////////////////////////////////////

/** Return space `id`, named `name`, inside `parent`. */
function space(id: string, name: string, parent?: string, fedBy: string[] = []): Space {
  return {
    id, name, type: "room", parentSpaceId: parent, parentZoneIds: [], containsAssetIds: [],
    fedByAssetIds: fedBy, props: {},
  };
}

/** Return asset `id`, with source `s.{id}` if `points`. */
function asset(id: string, points = true): Asset {
  return {
    id, name: id.toUpperCase(), type: "mech.vav", parentZoneIds: [], fedByAssetIds: [],
    sourceIds: points ? [`s.${id}`] : [], props: {},
  };
}

/** Return map point `id` of type `type`. */
function point(id: number, type: string, unit?: string): SourceMapPoint {
  return { id, name: type, type, addr: `av.${id}`, kind: "num", unit, writable: false };
}

/**
 * A building: two floors, with rooms served by VAVs, one by a
 * zone, and a mechanical room with equipment only located in
 * it.
 */
function proj(): Proj {
  const vav = (id: string) => asset(id);
  return new Proj({
    meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD" },
    zones: [{ id: "z.1", name: "Zone 1", type: "hvac", feedsSpaceIds: ["sp.202"], fedByAssetIds: ["v3"] }],
    spaces: [
      space("sp.1", "HQ"),
      space("sp.2", "Floor 2", "sp.1"),
      space("sp.3", "Floor 1", "sp.1"),
      space("sp.201", "Room 201", "sp.2", ["v1"]),
      space("sp.210", "Room 210", "sp.2", ["v2"]),
      space("sp.202", "Room 202", "sp.2"),
      space("sp.101", "Mechanical", "sp.3"),
    ],
    assets: [vav("v1"), vav("v2"), vav("v3")],
    sources: ["v1", "v2", "v3"].map((id) => ({
      id: `s.${id}`, name: id, type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: "sm.1",
    })),
    sourceMaps: [{
      id: "sm.1",
      name: "VAV",
      points: [
        point(1, "zone_air_temp_sensor", "°F"),
        point(2, "zone_air_temp_setpoint", "°F"),
        point(3, "zone_air_temp_setpoint", "°F"),
        point(4, "zone_co2_sensor", "ppm"),
      ],
    }],
  });
}

/** Return the values `vals`, by point id, all read ok. */
function vals(vals: Record<string, number>): Map<string, PointVal> {
  return new Map(Object.entries(vals).map(([id, val]) => [id, { id, val, status: "ok" }]));
}

//////////////////////////////////////////////////////////////////////////
// Tests
//////////////////////////////////////////////////////////////////////////

describe("rooms", () => {
  test("a room is a space with none inside it, served by equipment, by name", () => {
    const rooms = roomsOf(proj());
    assert.deepEqual(rooms.map((r) => r.space.name), ["Room 201", "Room 202", "Room 210"]);
    assert.equal(rooms[0].parent?.name, "Floor 2");
  });

  test("a room served only through a zone gets the zone's equipment", () => {
    const room = roomsOf(proj()).find((r) => r.space.id === "sp.202");
    assert.deepEqual(room?.assets.map((a) => a.id), ["v3"]);
  });

  test("a room's points come from its equipment, with every setpoint", () => {
    const room = roomsOf(proj())[0];
    assert.equal(room.points.temp?.id, "s.v1.1");
    assert.deepEqual(room.points.setpoints.map((p) => p.id), ["s.v1.2", "s.v1.3"]);
    assert.equal(room.points.co2?.id, "s.v1.4");
    assert.deepEqual(room.sourceIds, ["s.v1"]);
  });

  test("the rooms inside a space are those at any depth below it", () => {
    assert.equal(roomsOf(proj(), "sp.1").length, 3);
    assert.equal(roomsOf(proj(), "sp.2").length, 3);
    assert.equal(roomsOf(proj(), "sp.3").length, 0);
  });
});

describe("readings", () => {
  test("a room's range runs from its lowest setpoint to its highest", () => {
    const room = roomsOf(proj())[0];
    const r = readingOf(room, vals({ "s.v1.1": 72, "s.v1.2": 74, "s.v1.3": 70 }));
    assert.deepEqual(r, { temp: 72, low: 70, high: 74, unit: "°F" });
    assert.equal(tempState(r), "ok");
  });

  test("with only one setpoint, the range is a band either side of it", () => {
    const room = roomsOf(proj())[0];
    const r = readingOf(room, vals({ "s.v1.1": 72, "s.v1.2": 71 }));
    assert.equal(r.low, 69);
    assert.equal(r.high, 73);
  });

  test("a value in fault counts as no value", () => {
    const room = roomsOf(proj())[0];
    const r = readingOf(room, new Map([["s.v1.1", { id: "s.v1.1", val: "na", status: "fault" }]]));
    assert.equal(r.temp, undefined);
    assert.equal(tempState(r), "unknown");
  });
});

describe("issues", () => {
  test("warm and cold are measured from the setpoint they cross", () => {
    const [warm] = issuesOf({ temp: 76, low: 70, high: 74, unit: "°F" });
    assert.equal(warm.kind, "warm");
    assert.equal(warm.severity, 2);
    assert.equal(warm.reading, "76.0 °F");
    assert.equal(warm.off, "2.0° above setpoint");
    assert.equal(issuesOf({ temp: 68, low: 70, high: 74 })[0].kind, "cold");
    assert.deepEqual(issuesOf({ temp: 72, low: 70, high: 74 }), []);
  });

  test("air is held to its targets, and the worst issue comes first", () => {
    const issues = issuesOf({ temp: 72, low: 70, high: 74, co2: 1350, humidity: 25 });
    assert.deepEqual(issues.map((i) => i.kind), ["co2", "dry"]);
  });

  test("an empty room ranks below an occupied one, however bad", () => {
    const empty = { temp: 80, high: 74, occupied: false };
    const busy = { temp: 75, high: 74, occupied: true };
    assert.ok(rank(busy, issuesOf(busy)) > rank(empty, issuesOf(empty)));
  });
});
