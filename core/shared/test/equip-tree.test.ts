// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Proj } from "../src/proj.ts";
import { type EquipItem, equipTree, projSystems, systemPieces, treePath } from "../src/equip-tree.ts";
import { BUILDING, testProj } from "./test-proj.ts";

/** An item by its label, then those of what is under it. */
type Labels = [string, ...Labels[]];

/** Return the tree of `proj`, by its labels. */
function labels(proj: Proj): Labels[] {
  const of = (i: EquipItem): Labels => [i.label, ...i.children.map(of)];
  return equipTree(proj, (id) => id).map(of);
}

/** Return the names of `list`. */
const names = (list: readonly { name: string }[]) => list.map((x) => x.name);

describe("equipTree", () => {
  test("has no links if it isn't given any", () => {
    assert.deepEqual(equipTree(BUILDING).map((i) => i.href), [undefined, undefined, undefined, undefined, undefined]);
  });

  test("lists air by system, then each other system, then the rest by kind", () => {
    assert.deepEqual(labels(BUILDING), [
      ["Air",
        ["Outside Air", ["ERW-1"], ["OAF-1"], ["EF-1"]],
        ["AHU-1", ["VAV-2"], ["VAV-10"]],
        ["Toilet Exhaust", ["EF-2"]]],
      ["Hot Water", ["B-1"], ["HWP-1"], ["CUH-1"], ["HX-1"]],
      ["Loop", ["CT-1"], ["HX-1"]],
      ["Sensors", ["IAQ-1"]],
      ["Meters", ["M-1", ["M-1A"]]],
    ]);
  });

  test("links each system and group by its id, and each asset by its own", () => {
    const items = equipTree(BUILDING, (id) => `/${id}`);
    assert.deepEqual(items.map((i) => i.href), ["/air", "/Hot Water", "/Loop", "/sensors", "/meters"]);
    assert.equal(treePath(items, "AHU-1").at(-1)?.href, "/AHU-1");
  });

  test("an asset in two systems is in both, with its own id where it makes the water", () => {
    const items = equipTree(BUILDING, (id) => id);
    const twice = items.flatMap((i) => i.children).filter((i) => i.label === "HX-1");
    assert.deepEqual(twice.map((i) => [i.id, i.href]), [["Hot Water/HX-1", "HX-1"], ["HX-1", "HX-1"]]);
    assert.deepEqual(twice.map((i) => i.asset?.name), ["HX-1", "HX-1"]);
    assert.deepEqual(treePath(items, "HX-1").map((i) => i.label), ["Loop", "HX-1"]);
  });

  test("a system of air with several air handlers is a group of them, by its name", () => {
    const proj = testProj([["AHU-1", "mech.ahu"], ["AHU-2", "mech.ahu"], ["VAV-1", "mech.vav", ["AHU-1"]],
      ["VAV-2", "mech.vav", ["AHU-2"]]], { "East Air": ["air", ["AHU-1", "AHU-2", "VAV-1", "VAV-2"]] });
    assert.deepEqual(labels(proj), [["Air", ["East Air", ["AHU-1", ["VAV-1"]], ["AHU-2", ["VAV-2"]]]]]);
  });

  test("what is in an AHU's system but not fed by it hangs under it too", () => {
    const proj = testProj([["OAF-1", "mech.fan", [], "outside"], ["AHU-1", "mech.ahu", ["OAF-1"]],
      ["VAV-1", "mech.vav", ["AHU-1"]], ["IAQ-1", "mech.iaq"]],
      { "AHU-1 Air": ["air", ["IAQ-1", "OAF-1", "VAV-1", "AHU-1"]] });
    assert.deepEqual(labels(proj), [["Air", ["AHU-1", ["IAQ-1"], ["OAF-1"], ["VAV-1"]]]]);
  });

  test("with no systems, everything is by kind, under what feeds it of its own kind", () => {
    const proj = testProj([["B-1", "mech.boiler"], ["HWP-1", "mech.pump", ["B-1"]], ["AHU-1", "mech.ahu"],
      ["VAV-1", "mech.vav", ["HWP-1", "AHU-1"]], ["EF-1", "mech.fan"], ["X", "generic"]]);
    assert.deepEqual(labels(proj), [["Air", ["AHU-1", ["VAV-1"]]], ["Fans", ["EF-1"]], ["Heating", ["B-1"]],
      ["Water", ["HWP-1"]], ["Other", ["X"]]]);
  });

  test("assets that feed each other in a loop are still listed, once each", () => {
    const loop: [string, string, string[]][] = [["VAV-1", "mech.vav", ["VAV-2"]], ["VAV-2", "mech.vav", ["VAV-1"]]];
    assert.deepEqual(labels(testProj(loop)), [["Air", ["VAV-1", ["VAV-2"]]]]);
    assert.deepEqual(labels(testProj(loop, { S: ["air", ["VAV-1", "VAV-2"]] })),
      [["Air", ["S", ["VAV-1", ["VAV-2"]]]]]);
  });
});

describe("projSystems", () => {
  test("lists outside air, the rest of the air, exhaust, then the others by name", () => {
    assert.deepEqual(names(projSystems(BUILDING)),
      ["Outside Air", "Floor 1 Air", "Toilet Exhaust", "Hot Water", "Loop"]);
  });

  test("leaves out a system with nothing to list", () => {
    const proj = testProj([["RA-1", "mech.duct"]], { Empty: ["water", []], Ducts: ["air", ["RA-1"]] });
    assert.deepEqual(projSystems(proj), []);
  });
});

describe("systemPieces", () => {
  test("starts with the head, or what makes the water then its pumps, or goes the way air does", () => {
    const pieces = (id: string) => names(systemPieces(BUILDING, BUILDING.system(id)!));
    assert.deepEqual(pieces("Floor 1 Air"), ["AHU-1", "VAV-2", "VAV-10"]);
    assert.deepEqual(pieces("Hot Water"), ["B-1", "HWP-1", "CUH-1", "HX-1"]);
    assert.deepEqual(pieces("Outside Air"), ["ERW-1", "OAF-1", "EF-1"]);
  });
});
