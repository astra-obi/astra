// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset, Source, Space, System, Zone } from "../src/model.ts";
import { Proj } from "../src/proj.ts";

/** Return a source, bound to `sourceMapId` if given. */
function source(id: string, sourceMapId?: string): Source {
  return { id, name: id, type: "bacnet", addr: "", enabled: true, bound: sourceMapId !== undefined, sourceMapId };
}

const zone: Zone = { id: "z.1", name: "HVAC", type: "hvac", feedsSpaceIds: [], fedByAssetIds: [] };
const space: Space = {
  id: "sp.1", name: "Floor 1", type: "floor",
  parentZoneIds: [], containsAssetIds: [], fedByAssetIds: [], fedBySystemIds: [], props: {},
};
const system: System = {
  id: "sys.1", name: "Floor 1 Air", type: "air",
  assetIds: ["a.1"], fedBySystemIds: [], feedsSystemIds: [], feedsSpaceIds: ["sp.1"], props: {},
};
const asset: Asset = {
  id: "a.1", name: "AHU-1", type: "mech.ahu",
  parentZoneIds: [], parentSystemIds: ["sys.1"], fedByAssetIds: [], fedBySystemIds: [], sourceIds: [], props: {},
};

const proj = new Proj({
  meta: { id: 7, name: "Test", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
  zones: [zone], spaces: [space], systems: [system], assets: [asset],
  sources: [source("s.1", "sm.1"), source("s.2", "sm.1"), source("s.3")],
  sourceMaps: [{ id: "sm.1", name: "VAV", points: [
    { id: 1, name: "ZN-T", type: "temp", addr: "AI1", kind: "num", unit: "°F", writable: false, props: {} },
    { id: 2, name: "OCC", type: "occ", addr: "BV1", kind: "bool", writable: true, props: {},
      enumStates: [{ val: 0, name: "Unocc" }, { val: 1, name: "Occ" }] },
  ] }],
});

describe("Proj", () => {
  test("finds each kind of entity by its id", () => {
    assert.equal(proj.zone("z.1"), zone);
    assert.equal(proj.space("sp.1"), space);
    assert.equal(proj.system("sys.1"), system);
    assert.equal(proj.asset("a.1"), asset);
    assert.equal(proj.source("s.2")?.id, "s.2");
    assert.equal(proj.sourceMap("sm.1")?.name, "VAV");
  });

  test("an id of another kind, or of none, finds nothing", () => {
    assert.equal(proj.asset("z.1"), undefined);
    assert.equal(proj.zone("z.9"), undefined);
    assert.equal(proj.system("sys.9"), undefined);
    assert.equal(proj.entity("a.9"), undefined);
  });

  test("entity finds one of any kind", () => {
    assert.equal(proj.entity("z.1"), zone);
    assert.equal(proj.entity("sp.1"), space);
    assert.equal(proj.entity("sys.1"), system);
    assert.equal(proj.entity("a.1"), asset);
    assert.equal(proj.entity("s.3")?.id, "s.3");
  });

  test("lists each kind, in order, as a new iterator each call", () => {
    assert.deepEqual(proj.sources().map((s) => s.id).toArray(), ["s.1", "s.2", "s.3"]);
    assert.deepEqual(proj.zones().toArray(), [zone]);
    assert.deepEqual(proj.systems().toArray(), [system]);
    const assets = proj.assets();
    assert.deepEqual(assets.toArray(), [asset]);
    assert.deepEqual(assets.toArray(), []);
    assert.deepEqual(proj.assets().toArray(), [asset]);
  });

  test("sizes each kind", () => {
    assert.deepEqual(
      [proj.zoneSize(), proj.spaceSize(), proj.systemSize(), proj.assetSize(), proj.sourceSize(), proj.sourceMapSize()],
      [1, 1, 1, 1, 3, 1],
    );
  });

  test("a source's points are its map's, with the source's id first", () => {
    assert.deepEqual(proj.points("s.1").map((p) => p.id), ["s.1.1", "s.1.2"]);
    assert.deepEqual(proj.points("s.2").map((p) => p.id), ["s.2.1", "s.2.2"]);
    assert.equal(proj.points("s.1")[1].enumStates?.[1].name, "Occ");
  });

  test("an unbound or unknown source has none", () => {
    assert.deepEqual(proj.points("s.3"), []);
    assert.deepEqual(proj.points("s.9"), []);
  });

  test("points are resolved once, then cached", () => {
    assert.equal(proj.points("s.1"), proj.points("s.1"));
  });

  test("its JSON is its fields alone, and makes the same Proj", () => {
    const json = JSON.parse(JSON.stringify(proj));
    assert.deepEqual(Object.keys(json), ["meta", "zones", "spaces", "systems", "assets", "sources", "sourceMaps"]);
    const copy = new Proj(json);
    assert.deepEqual(copy.points("s.2"), proj.points("s.2"));
    assert.deepEqual(copy.asset("a.1"), asset);
    assert.deepEqual(copy.system("sys.1"), system);
    assert.deepEqual(JSON.parse(JSON.stringify(copy)), json);
  });
});
