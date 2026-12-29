// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset } from "../src/model.ts";
import { Proj } from "../src/proj.ts";
import { systemParts } from "../src/systems.ts";

/**
 * An asset: its id, which is its name too; its type, less
 * "mech."; the assets and systems that feed it; and its air
 * stream.
 */
type Spec = [id: string, type: string, fedBy?: string[], airStream?: string];

/**
 * Return a function giving the parts of one system, by the names
 * of their assets, of a project with `assets` and `systems`:
 * each its type, the ids of its assets, and its props.
 */
function parts(assets: Spec[], systems: Record<string, ["air" | "water", string[], Record<string, string>?]>) {
  const isSystem = (id: string) => id in systems;
  const proj = new Proj({
    meta: { id: 1, name: "Test", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [], spaces: [], sources: [], sourceMaps: [],
    systems: Object.entries(systems).map(([id, [type, assetIds, props = {}]]) => ({
      id, name: id, type, assetIds, props, fedBySystemIds: [], feedsSystemIds: [], feedsSpaceIds: [],
    })),
    assets: assets.map(([id, type, fedBy = [], air_stream]): Asset => ({
      id, name: id, type: `mech.${type}`, parentZoneIds: [], sourceIds: [],
      parentSystemIds: Object.entries(systems).filter(([, [, ids]]) => ids.includes(id)).map(([s]) => s),
      fedByAssetIds: fedBy.filter((f) => !isSystem(f)), fedBySystemIds: fedBy.filter(isSystem),
      props: air_stream === undefined ? {} : { air_stream },
    })),
  });
  return (id: string) => {
    const { assets, head, makers, pumps, serves } = systemParts(proj, proj.system(id)!);
    const names = (list: readonly Asset[]) => list.map((a) => a.name);
    return { assets: names(assets), head: head?.name, makers: names(makers), pumps: names(pumps),
      serves: names(serves) };
  };
}

describe("systemParts lists all of a system's equipment", () => {
  const of = parts([
    ["B-1", "boiler"], ["A-P", "pump", ["B-1"]], ["A-M", "btu_meter"], ["VAV-1", "vav", ["Z-AHU"]], ["Z-AHU", "ahu"],
    ["RA-1", "duct", [], "return"], ["A-EF", "fan", ["ERW-1"], "relief"], ["A-OAF", "fan", ["ERW-1"], "outside"],
    ["ERW-1", "heat_wheel", ["RA-1"]],
  ], {
    Hot: ["water", ["A-M", "A-P", "B-1"]],
    Air: ["air", ["VAV-1", "Z-AHU"]],
    OA: ["air", ["A-EF", "A-OAF", "ERW-1", "RA-1"], { air_stream: "outside" }],
  });

  test("its head, or what makes its water then its pumps, then the rest by name", () => {
    assert.deepEqual([of("Hot").assets, of("Air").assets], [["B-1", "A-P", "A-M"], ["Z-AHU", "VAV-1"]]);
  });

  test("for outside air, the way the air goes, then what takes air away", () => {
    assert.deepEqual(of("OA").assets, ["ERW-1", "A-OAF", "A-EF", "RA-1"]);
  });
});

describe("systemParts of a system of water", () => {
  const of = parts([
    ["B-1", "boiler"], ["P-1", "pump", ["B-1"]], ["P-2", "pump", ["B-1"]], ["UH-1", "unit_heater", ["Hot"]],
    ["M-1", "btu_meter"], ["V-1", "valve", ["B-1"]], ["HX-1", "hx", ["B-1"]], ["CT-1", "ct"],
    ["VAV-10", "vav", ["Hot"]], ["VAV-2", "vav", ["P-1"]], ["WSHP-1", "hp", ["HX-1"]], ["CH-1", "chiller", ["Loop"]],
    ["AHU-1", "ahu", ["Cold"]],
  ], {
    Hot: ["water", ["HX-1", "M-1", "P-2", "UH-1", "B-1", "V-1", "P-1"]],
    Loop: ["water", ["HX-1", "CT-1"]],
    Cold: ["water", ["CH-1"]],
  });

  test("has what makes its water, its pumps, and all it serves, its own equipment too, by name", () => {
    assert.deepEqual(of("Hot"), { assets: ["B-1", "P-1", "P-2", "HX-1", "M-1", "UH-1", "V-1"], head: undefined,
      makers: ["B-1"], pumps: ["P-1", "P-2"], serves: ["HX-1", "UH-1", "V-1", "VAV-2", "VAV-10"] });
  });

  test("a heat exchanger makes the water of the loop it heats, and what it feeds is served by that loop", () => {
    assert.deepEqual(of("Loop"), { assets: ["CT-1", "HX-1"], head: undefined, makers: ["CT-1", "HX-1"], pumps: [],
      serves: ["CH-1", "WSHP-1"] });
  });

  test("a chiller another system cools still makes its own water", () => {
    assert.deepEqual(of("Cold").makers, ["CH-1"]);
  });
});

describe("systemParts of a system of air", () => {
  test("its head is what the rest hangs under, whatever feeds it and whatever else is in it", () => {
    const of = parts([
      ["OAF-1", "fan", [], "outside"], ["AHU-1", "ahu", ["OAF-1"]], ["VAV-1", "vav", ["AHU-1"]], ["IAQ-1", "iaq"],
    ], { Air: ["air", ["IAQ-1", "VAV-1", "OAF-1", "AHU-1"]] });
    assert.deepEqual([of("Air").head, of("Air").makers, of("Air").pumps], ["AHU-1", [], []]);
    assert.ok(of("Air").serves.includes("VAV-1"));
  });

  test("a sole asset is the head, but two air handlers, or VAVs with none, have none", () => {
    const of = parts([
      ["RTU-1", "rtu"], ["AHU-1", "ahu"], ["AHU-2", "ahu"], ["VAV-1", "vav", ["AHU-1"]], ["VAV-2", "vav", ["AHU-2"]],
      ["VAV-3", "vav"], ["VAV-4", "vav"],
    ], {
      One: ["air", ["RTU-1"]], Two: ["air", ["AHU-1", "AHU-2", "VAV-1", "VAV-2"]], None: ["air", ["VAV-3", "VAV-4"]],
    });
    assert.deepEqual([of("One").head, of("Two").head, of("None").head], ["RTU-1", undefined, undefined]);
  });

  test("outside air serves only what is outside it, and not what only its return main feeds", () => {
    const of = parts([
      ["RA-1", "duct", [], "return"], ["ERW-1", "heat_wheel", ["RA-1"]], ["OAF-1", "fan", ["ERW-1"], "outside"],
      ["EF-1", "fan", ["ERW-1"], "relief"], ["AC-1", "ahu", ["OAF-1", "RA-1"]], ["AC-2", "ahu", ["RA-1"]],
    ], { OA: ["air", ["RA-1", "ERW-1", "OAF-1", "EF-1"], { air_stream: "outside" }] });
    assert.deepEqual(of("OA").serves, ["AC-1"]);
  });
});
