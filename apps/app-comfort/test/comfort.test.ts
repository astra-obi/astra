// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset, PointVal, SourceMapPoint, Space } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import {
  formatPct, formatRange, issuesOf, rank, readingOf, roomsOf, tempHeat, tempState,
} from "../src/client/comfort.ts";
import { homeSpace, spaceIcon, type SpaceNode, spaceTree } from "../src/client/space-tree.ts";

//////////////////////////////////////////////////////////////////////////
// Fixtures
//////////////////////////////////////////////////////////////////////////

/** Return space `id`, named `name`, inside `parent`. */
function space(id: string, name: string, parent?: string, fedBy: string[] = []): Space {
  return {
    id, name, type: "room", parentSpaceId: parent, parentZoneIds: [], containsAssetIds: [],
    fedByAssetIds: fedBy, fedBySystemIds: [], props: {},
  };
}

/** Return asset `id`, with source `s.{id}` if `points`. */
function asset(id: string, points = true): Asset {
  return {
    id, name: id.toUpperCase(), type: "mech.vav",
      parentZoneIds: [], parentSystemIds: [], fedByAssetIds: [], fedBySystemIds: [],
    sourceIds: points ? [`s.${id}`] : [], props: {},
  };
}

/** Return map point `id` of type `type`, with `props`. */
function point(id: number, type: string, unit?: string, props: Record<string, string> = {}): SourceMapPoint {
  return { id, name: type, type, addr: `av.${id}`, kind: "num", unit, writable: false, props };
}

/**
 * Return the one room of a building whose VAV has `points`, as
 * its source map's.
 */
function roomWith(points: SourceMapPoint[]) {
  const p = new Proj({
    meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [],
    spaces: [space("sp.1", "Floor 1"), space("sp.101", "Room 101", "sp.1", ["v1"])],
    systems: [],
    assets: [asset("v1")],
    sources: [{ id: "s.v1", name: "v1", type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: "sm.1" }],
    sourceMaps: [{ id: "sm.1", name: "VAV", points }],
  });
  return roomsOf(p)[0];
}

/** The setpoints of a VAV that says which is which, by props. */
const MODED = [
  point(1, "zone_air_temp_sensor", "°C", { modifier: "local" }),
  point(2, "zone_air_temp_sensor", "°C", { modifier: "effective" }),
  point(3, "zone_air_temp_setpoint", "°C", { modifier: "effective" }),
  point(4, "zone_air_temp_setpoint", "°C", { mode: "cooling", modifier: "effective" }),
  point(5, "zone_air_temp_setpoint", "°C", { mode: "heating", modifier: "effective" }),
  point(6, "zone_air_temp_setpoint", "°C", { mode: "cooling", schedule: "unoccupied" }),
  point(7, "zone_air_temp_setpoint", "°C", { mode: "heating", schedule: "unoccupied" }),
];

/**
 * A building: two floors, with rooms served by VAVs, one by a
 * zone, and a mechanical room with equipment only located in
 * it.
 */
function proj(): Proj {
  const vav = (id: string) => asset(id);
  return new Proj({
    meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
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
    systems: [],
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

  test("a temperature just past a setpoint is in range, held as close as controls hold it", () => {
    assert.deepEqual(issuesOf({ temp: 22.46, low: 22.5, high: 23.9, unit: "°C" }), []);
    assert.equal(tempState({ temp: 22.46, low: 22.5, high: 23.9, unit: "°C" }), "ok");
    assert.equal(tempState({ temp: 23.87, low: 23.89, high: 23.89, unit: "°C" }), "ok");
    assert.equal(tempState({ temp: 74.9, low: 70, high: 74, unit: "°F" }), "ok");
  });

  test("past the tolerance, a temperature is out, and how far is still from the setpoint", () => {
    const [cold] = issuesOf({ temp: 21.9, low: 22.5, high: 23.9, unit: "°C" });
    assert.equal(cold.kind, "cold");
    assert.equal(cold.off, "0.6° below setpoint");
    assert.equal(tempState({ temp: 75.1, low: 70, high: 74, unit: "°F" }), "warm");
  });

  test("a heatmap steps up with how far a room is from its setpoint", () => {
    const at = (temp: number) => tempHeat({ temp, low: 70, high: 74, unit: "°F" });
    assert.deepEqual([at(72), at(74.9), at(75.5), at(76.5), at(80)], [0, 0, 1, 2, 3]);
    assert.deepEqual([at(68.5), at(66)], [-1, -3]);
    assert.equal(tempHeat({ temp: 20, low: 22.5, high: 23.9, unit: "°C" }), -3);
    assert.equal(tempHeat({ low: 70, high: 74 }), undefined);
  });

  test("air is held to its targets, and the worst issue comes first", () => {
    const issues = issuesOf({ temp: 72, low: 70, high: 74, co2: 1350, humidity: 25 });
    assert.deepEqual(issues.map((i) => i.kind), ["co2", "dry"]);
  });

  test("an empty room ranks below an occupied one, however bad", () => {
    const empty = { temp: 80, high: 74, occupied: false };
    const busy = { temp: 75.5, high: 74, occupied: true };
    assert.ok(rank(busy, issuesOf(busy)) > rank(empty, issuesOf(empty)));
  });
});

describe("setpoints", () => {
  test("a room's effective temperature, the one in control, is the one read", () => {
    assert.equal(roomWith(MODED).points.temp?.id, "s.v1.2");
  });

  test("a room's range runs from its effective heating setpoint to its effective cooling one", () => {
    const room = roomWith(MODED);
    assert.deepEqual(room.points.setpoints.map((p) => p.id), ["s.v1.4", "s.v1.5"]);
    const r = readingOf(room, vals({ "s.v1.2": 22, "s.v1.4": 23.1, "s.v1.5": 21.4, "s.v1.6": 29.4, "s.v1.7": 15.6 }));
    assert.deepEqual([r.low, r.high], [21.4, 23.1]);
  });

  test("with only an effective heating setpoint, a room can be too cold but never too warm", () => {
    const room = roomWith([MODED[1], MODED[2], MODED[4], MODED[6]]);
    assert.deepEqual(room.points.setpoints.map((p) => p.id), ["s.v1.5"]);
    const r = readingOf(room, vals({ "s.v1.2": 30, "s.v1.5": 18.3 }));
    assert.deepEqual([r.low, r.high], [18.3, undefined]);
    assert.equal(tempState(r), "ok");
    assert.equal(tempState({ ...r, temp: 17 }), "cold");
    assert.equal(formatRange(r), "≥ 18.3 °C");
  });

  test("with one effective setpoint and no modes, the range is a band either side of it", () => {
    const room = roomWith([MODED[1], MODED[2], MODED[5], MODED[6]]);
    assert.deepEqual(room.points.setpoints.map((p) => p.id), ["s.v1.3"]);
    const r = readingOf(room, vals({ "s.v1.2": 22, "s.v1.3": 22 }));
    assert.deepEqual([r.low, r.high], [21, 23]);
  });

  test("with no effective setpoint, those only for when a room is unoccupied are left out", () => {
    const occ = point(8, "zone_air_temp_setpoint", "°C", { mode: "heating", schedule: "occupied" });
    const room = roomWith([MODED[0], occ, MODED[5], MODED[6]]);
    assert.deepEqual(room.points.setpoints.map((p) => p.id), ["s.v1.8"]);
  });
});

//////////////////////////////////////////////////////////////////////////
// Scores
//////////////////////////////////////////////////////////////////////////

describe("scores", () => {
  test("a score shows as a whole percent, or a dash if nothing was counted", () => {
    assert.equal(formatPct({ inRange: 99, counted: 200, pct: 49.5 }), "50%");
    assert.equal(formatPct({ inRange: 0, counted: 0, pct: null }), "–");
  });

  test("a score is only 100% if every sample was in range, or 0% if none was", () => {
    assert.equal(formatPct({ inRange: 999, counted: 1000, pct: 99.9 }), "99%");
    assert.equal(formatPct({ inRange: 1, counted: 1000, pct: 0.1 }), "1%");
    assert.equal(formatPct({ inRange: 10, counted: 10, pct: 100 }), "100%");
    assert.equal(formatPct({ inRange: 0, counted: 10, pct: 0 }), "0%");
  });
});

//////////////////////////////////////////////////////////////////////////
// Space tree
//////////////////////////////////////////////////////////////////////////

describe("space tree", () => {
  /** Return `nodes` as names, each with its children's. */
  const names = (nodes: readonly SpaceNode[]): unknown[] =>
    nodes.map((n) => (n.children.length === 0 ? n.space.name : [n.space.name, names(n.children)]));

  test("the tree nests the spaces holding rooms, by name, and leaves out the rest", () => {
    const p = proj();
    assert.deepEqual(names(spaceTree(p, roomsOf(p))), [["HQ", [["Floor 2", ["Room 201", "Room 202", "Room 210"]]]]]);
  });

  test("the home space is the top of the tree, when it has just one", () => {
    const p = proj();
    assert.equal(homeSpace(p, roomsOf(p))?.name, "HQ");
    assert.equal(homeSpace(p, []), undefined);
  });

  test("a space's icon is its type's, or a pin for a type with none", () => {
    const p = proj();
    assert.equal(spaceIcon(p.space("sp.201")!), "door");
    assert.equal(spaceIcon({ ...p.space("sp.1")!, type: "outdoor" }), "map-pin");
  });
});
