// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import { drawsSchematic } from "../src/client/draws-schematic.ts";

/** Return asset `id`, `name`, of `type`, fed by `fedBy`. */
function asset(id: string, name: string, type: string, fedBy: string[] = []): Asset {
  return {
    id, name, type,
    parentZoneIds: [], parentSystemIds: [], fedByAssetIds: fedBy, fedBySystemIds: [], sourceIds: [], props: {},
  };
}

const proj = new Proj({
  meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
  zones: [], spaces: [], sources: [], sourceMaps: [],
  systems: [],
  assets: [
    asset("a.1", "B-1", "mech.boiler"),
    asset("a.2", "HWP-1", "mech.pump", ["a.1"]),
    asset("a.3", "CUH-1", "mech.unit_heater", ["a.2"]),
    asset("a.4", "AHU-1", "mech.ahu", ["a.2"]),
    asset("a.5", "VAV-1", "mech.vav", ["a.4"]),
    asset("a.6", "EF-1", "mech.fan"),
    asset("a.7", "IAQ-1", "mech.iaq"),
    asset("a.8", "M-1", "elec.meter"),
    asset("a.9", "OAF-1", "mech.fan"),
    asset("a.10", "ERW-1", "mech.heat_wheel", ["a.9"]),
    asset("a.11", "AHU-2", "mech.ahu", ["a.10"]),
  ],
});

describe("drawsSchematic", () => {
  test("is false for what makes or pumps a plant's water, and its terminals", () => {
    assert.deepEqual(["a.1", "a.2", "a.3"].map((id) => drawsSchematic(proj, proj.asset(id)!)), [false, false, false]);
  });

  test("is false for outside air, which each air handler it feeds draws", () => {
    assert.deepEqual(["a.9", "a.10"].map((id) => drawsSchematic(proj, proj.asset(id)!)), [false, false]);
  });

  test("is false for sensors and meters, which have no flow to draw", () => {
    assert.deepEqual(["a.7", "a.8"].map((id) => drawsSchematic(proj, proj.asset(id)!)), [false, false]);
  });

  test("is true for the rest, even what a plant serves", () => {
    assert.deepEqual(["a.4", "a.5", "a.6", "a.11"].map((id) => drawsSchematic(proj, proj.asset(id)!)),
      [true, true, true, true]);
  });
});
