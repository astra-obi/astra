// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { pagedSystems, projSystems, systemPieces } from "../src/client/proj-systems.ts";
import { BUILDING, testProj } from "./test-proj.ts";

/** Return the names of `list`. */
const names = (list: readonly { name: string }[]) => list.map((x) => x.name);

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

describe("pagedSystems", () => {
  test("is every system an asset is in, but one its AHU's page stands for", () => {
    const paged = (id: string) => names(pagedSystems(BUILDING, BUILDING.asset(id)!)).sort();
    assert.deepEqual(paged("HX-1"), ["Hot Water", "Loop"]);
    assert.deepEqual(paged("OAF-1"), ["Outside Air"]);
    assert.deepEqual([paged("AHU-1"), paged("VAV-2"), paged("M-1")], [[], [], []]);
  });
});
