// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { BUILDING, testProj } from "../../../core/shared/test/test-proj.ts";
import { drawsSchematic } from "../src/client/draws-schematic.ts";

/** Return those of `ids` in the test building that are drawn. */
const drawn = (...ids: string[]) => ids.filter((id) => drawsSchematic(BUILDING, BUILDING.asset(id)!));

describe("drawsSchematic", () => {
  test("is false for the equipment of a system of water, which its page draws", () => {
    assert.deepEqual(drawn("B-1", "HWP-1", "CUH-1", "HX-1", "CT-1"), []);
  });

  test("is false for outside air, which each air handler it feeds draws", () => {
    assert.deepEqual(drawn("ERW-1", "OAF-1", "EF-1"), []);
  });

  test("is false for sensors and meters, which have no flow to draw", () => {
    assert.deepEqual(drawn("IAQ-1", "M-1"), []);
  });

  test("is true for the rest: air handlers, VAVs, and exhaust fans", () => {
    assert.deepEqual(drawn("AHU-1", "VAV-2", "EF-2"), ["AHU-1", "VAV-2", "EF-2"]);
  });

  test("is true for a fan coil, though its system of water has it as its own", () => {
    const proj = testProj([["B-1", "mech.boiler"], ["FCU-1", "mech.fcu", ["B-1"]]],
      { "Hot Water": ["water", ["B-1", "FCU-1"]] });
    assert.equal(drawsSchematic(proj, proj.asset("FCU-1")!), true);
  });
});
