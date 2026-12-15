// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Source } from "../src/model.ts";
import { Proj } from "../src/proj.ts";

/** Return a source, bound to `sourceMapId` if given. */
function source(id: string, sourceMapId?: string): Source {
  return { id, name: id, type: "bacnet", addr: "", enabled: true, bound: sourceMapId !== undefined, sourceMapId };
}

const proj = new Proj({
  id: 7, name: "Test", city: "", tz: "America/New_York", currency: "USD",
  zones: [], spaces: [], assets: [],
  sources: [source("s.1", "sm.1"), source("s.2", "sm.1"), source("s.3")],
  sourceMaps: [{ id: "sm.1", name: "VAV", points: [
    { id: 1, name: "ZN-T", type: "temp", addr: "AI1", kind: "num", unit: "°F", writable: false },
    { id: 2, name: "OCC", type: "occ", addr: "BV1", kind: "bool", writable: true,
      enumStates: [{ val: 0, name: "Unocc" }, { val: 1, name: "Occ" }] },
  ] }],
});

describe("Proj", () => {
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
    assert.deepEqual(Object.keys(json), ["id", "name", "city", "tz", "currency", "zones", "spaces", "assets", "sources", "sourceMaps"]);
    assert.deepEqual(new Proj(json).points("s.2"), proj.points("s.2"));
  });
});
