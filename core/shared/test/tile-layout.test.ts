// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { drawSchematic, type Schematic } from "../src/internal/schematic.ts";
import type { TileSet } from "../src/internal/tile.ts";
import { BlockTileLayout } from "../src/internal/tile-layout.ts";
import type { SourceMapPoint } from "../src/model.ts";
import { Proj } from "../src/proj.ts";

/** Return a point named `name`, of type `type`, with `props`. */
function pt(name: string, type: string, props: Record<string, string> = {}): Omit<SourceMapPoint, "id"> {
  return { name, type, addr: "av.1", kind: "num", writable: false, props };
}

/**
 * Return the schematic of a VAV with `points`, which serves a
 * space named "Room 101". Its points get ids "s.1.1" on.
 */
function layout(points: Omit<SourceMapPoint, "id">[], type = "mech.vav"): Schematic | undefined {
  const proj = new Proj({
    meta: { id: 1, name: "Test", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [],
    spaces: [{ id: "sp.1", name: "Room 101", type: "room", parentZoneIds: [], containsAssetIds: [],
      fedByAssetIds: ["a.1"], props: {} }],
    assets: [{ id: "a.1", name: "VAV-1", type, parentZoneIds: [], fedByAssetIds: [], sourceIds: ["s.1"],
      props: {} }],
    sources: [{ id: "s.1", name: "VAV-1", type: "bacnet", addr: "", enabled: true, bound: true,
      sourceMapId: "sm.1" }],
    sourceMaps: [{ id: "sm.1", name: "VAV", points: points.map((p, i) => ({ ...p, id: i + 1 })) }],
  });
  return new BlockTileLayout().layout(proj, proj.asset("a.1")!);
}

/** Return the id of the point named `name` among `points`. */
function id(points: Omit<SourceMapPoint, "id">[], name: string): string {
  return `s.1.${points.findIndex((p) => p.name === name) + 1}`;
}

/** Return the names of the tiles of `s` in row `r`, in order. */
function row(s: Schematic, r: number, kind = (_: string) => true): string[] {
  return s.tiles.filter((t) => t.row === r && kind(t.tile)).sort((a, b) => a.col - b.col).map((t) => t.tile);
}

/** A Trane VAV's points, as Novant has them, in its order. */
const TRANE = [
  pt("high-flow-alarm", "discharge_air_flow_sensor", { limit: "max", modifier: "alarm" }),
  pt("temp-local", "zone_air_temp_sensor"),
  pt("temp-active", "zone_air_temp_sensor", { modifier: "effective" }),
  pt("sp-local", "zone_air_temp_setpoint", { modifier: "local" }),
  pt("co2-active", "zone_co2_sensor", { modifier: "effective" }),
  pt("dat", "discharge_air_temp_sensor"),
  pt("sp-bas", "zone_air_temp_setpoint"),
  pt("sp-active", "zone_air_temp_setpoint", { modifier: "effective" }),
  pt("sat", "inlet_air_temp_sensor"),
  pt("flow", "discharge_air_flow_sensor"),
  pt("flow-min", "discharge_air_flow_setpoint", { limit: "min" }),
  pt("damper-cmd", "damper_cmd"),
  pt("damper", "damper_sensor"),
  pt("valve-cmd", "hot_water_valve_cmd"),
  pt("valve", "hot_water_valve_sensor"),
  pt("cool-sp", "zone_air_temp_setpoint", { mode: "cooling", modifier: "effective" }),
  pt("unocc-cool-sp", "zone_air_temp_setpoint", { mode: "cooling", schedule: "unoccupied" }),
];

/** The Trane VAV with a fan, as a fan-powered box has. */
const FAN_POWERED = [...TRANE, pt("fan", "fan_run_sensor")];

const LANE = 1;
const isOverlay = (t: string) => ["probe", "alarm", "space"].includes(t);

describe("BlockTileLayout for a VAV", () => {
  test("draws the parts it has points for, in the order air reaches them", () => {
    const s = layout(TRANE)!;
    assert.deepEqual(row(s, LANE, (t) => !isOverlay(t)), [
      "duct-end", "duct",
      "duct", "damper", "duct",
      "duct", "coil", "duct",
      "duct", "duct-end",
    ]);
    assert.deepEqual([s.cols, s.rows], [14, 3]);
    const outlet = s.tiles.find((t) => t.tile === "duct-end" && t.col === 9);
    assert.deepEqual([outlet?.turn, outlet?.reverse], [180, true]);
  });

  test("gives each part its point and tone, and tags it above", () => {
    const s = layout(TRANE)!;
    const damper = s.tiles.find((t) => t.tile === "damper")!;
    const coil = s.tiles.find((t) => t.tile === "coil")!;
    assert.deepEqual([damper.tone, damper.slots.main], ["supply", id(TRANE, "damper")]);
    assert.deepEqual([coil.tone, coil.slots.main], ["heat", id(TRANE, "valve")]);
    assert.deepEqual(s.tags.filter((t) => t.row === 0).map((t) => [t.col, t.pointId]), [
      [damper.col, id(TRANE, "damper")],
      [coil.col, id(TRANE, "valve")],
    ]);
  });

  test("puts probes and tags below the duct for its sensors", () => {
    const s = layout(TRANE)!;
    assert.deepEqual(s.tiles.filter((t) => t.tile === "probe").map((t) => [t.col, t.slots.main]), [
      [1, id(TRANE, "sat")],
      [8, id(TRANE, "dat")],
    ]);
    assert.deepEqual(s.tags.filter((t) => t.row === 2).map((t) => [t.col, t.pointId]), [
      [1, id(TRANE, "sat")],
      [4.5, id(TRANE, "flow")],
      [8, id(TRANE, "dat")],
    ]);
  });

  test("tags the airflow half way along the duct after the damper", () => {
    const s = layout(TRANE)!;
    const col = (name: string) => s.tiles.find((t) => t.tile === name)!.col;
    const flow = s.tags.find((t) => t.pointId === id(TRANE, "flow"))!;
    assert.equal(flow.col, (col("damper") + col("coil")) / 2);

    // With only the outlet after it, the duct grows so the tag
    // stays two cells from the discharge temperature's.
    const points = [pt("damper", "damper_sensor"), pt("flow", "discharge_air_flow_sensor"),
      pt("dat", "discharge_air_temp_sensor")];
    const short = layout(points)!;
    const tag = (name: string) => short.tags.find((t) => t.pointId === id(points, name))!.col;
    assert.equal(tag("dat") - tag("flow"), 2);
    assert.equal(tag("flow") - short.tiles.find((t) => t.tile === "damper")!.col, 2);
  });

  test("shows the space it serves past the outlet, with the setpoint in control now", () => {
    const space = layout(TRANE)!.tiles.find((t) => t.tile === "space")!;
    assert.deepEqual([space.col, space.row, space.label], [10, LANE, "Room 101"]);
    assert.deepEqual(space.slots, { main: id(TRANE, "temp-active"), sp: id(TRANE, "sp-active") });
  });

  test("badges the part an alarm belongs to", () => {
    const s = layout(TRANE)!;
    const alarm = s.tiles.find((t) => t.tile === "alarm")!;
    assert.equal(alarm.col, s.tiles.find((t) => t.tile === "damper")!.col);
    assert.equal(alarm.slots.main, id(TRANE, "high-flow-alarm"));
  });

  test("air takes the inlet temperature until the coil, and the discharge from it on", () => {
    const s = layout(TRANE)!;
    const lane = s.tiles.filter((t) => t.row === LANE && !isOverlay(t.tile)).sort((a, b) => a.col - b.col);
    const coil = lane.findIndex((t) => t.tile === "coil");
    assert.ok(lane.slice(0, coil).every((t) => t.slots.air === id(TRANE, "sat")));
    assert.ok(lane.slice(coil).every((t) => t.slots.air === id(TRANE, "dat")));
    const noCoil = layout(TRANE.filter((p) => !p.name.startsWith("valve")))!;
    assert.ok(noCoil.tiles.filter((t) => t.tile === "duct").every((t) => t.slots.air === id(TRANE, "dat")));
  });

  test("ducts flow with the fan if it has one, or else the airflow", () => {
    const duct = (s: Schematic) => s.tiles.find((t) => t.tile === "duct")!.slots.main;
    assert.equal(duct(layout(TRANE)!), id(TRANE, "flow"));
    assert.equal(duct(layout(FAN_POWERED)!), id(FAN_POWERED, "fan"));
    assert.equal(row(layout(FAN_POWERED)!, LANE, (t) => !isOverlay(t)).indexOf("fan"), 6);
  });

  test("its title names the parts it has after the airflow", () => {
    assert.equal(layout([pt("damper", "damper_sensor")])!.title, "Airflow");
    assert.equal(layout(TRANE)!.title, "Airflow and reheat");
    assert.equal(layout(FAN_POWERED)!.title, "Airflow, fan and reheat");
  });

  test("a VAV with just a space temperature is a duct into its space", () => {
    const points = [pt("temp", "zone_air_temp_sensor")];
    const s = layout(points)!;
    assert.deepEqual(row(s, LANE), ["duct-end", "duct", "duct", "duct-end", "space"]);
    assert.deepEqual(s.tags, []);
    assert.deepEqual(s.tiles.find((t) => t.tile === "space")?.slots, { main: id(points, "temp") });
  });

  test("a VAV with no space points ends at its outlet", () => {
    const s = layout([pt("damper", "damper_sensor")])!;
    assert.equal(s.tiles.find((t) => t.tile === "space"), undefined);
    assert.equal(s.cols, 7);
  });

  test("tags above the duct keep to its top, and tags below to its bottom", () => {
    const s = layout(TRANE)!;
    assert.ok(s.tags.every((t) => t.align === (t.row === 0 ? "bottom" : "top")));
  });

  test("tags in a row are always at least two cells apart", () => {
    const cases = [TRANE, FAN_POWERED, [pt("sat", "inlet_air_temp_sensor"), pt("dat", "discharge_air_temp_sensor")]];
    for (const points of cases) {
      const s = layout(points)!;
      for (const a of s.tags) {
        for (const b of s.tags) {
          if (a !== b && a.row === b.row) assert.ok(Math.abs(a.col - b.col) >= 2, JSON.stringify([a, b]));
        }
      }
    }
  });

  test("a CAV is laid out as a VAV is, and other types not yet", () => {
    assert.deepEqual(layout(TRANE, "mech.cav"), layout(TRANE));
    assert.equal(layout(TRANE, "mech.chiller"), undefined);
  });

  test("every schematic it lays out draws with Astra's tiles", () => {
    const tiles = JSON.parse(readFileSync(new URL("../../schematics/tiles.json", import.meta.url), "utf8")) as TileSet;
    for (const points of [TRANE, FAN_POWERED, [pt("temp", "zone_air_temp_sensor")], []]) {
      assert.doesNotThrow(() => drawSchematic(layout(points)!, tiles));
    }
  });
});

/** A built-up AHU's points, as Lumon's AHU-1 has them. */
const BUILT_UP = [
  pt("dat", "discharge_air_temp_sensor"),
  pt("dat-sp", "discharge_air_temp_setpoint"),
  pt("mat", "mixed_air_temp_sensor"),
  pt("rat", "return_air_temp_sensor"),
  pt("sf-cmd", "discharge_fan_run_cmd"),
  pt("sf", "discharge_fan_run_sensor"),
  pt("sf-speed", "discharge_fan_speed_cmd"),
  pt("rf", "return_fan_run_cmd"),
  pt("rf-speed", "return_fan_speed_cmd"),
  pt("dsp", "discharge_air_pressure_sensor"),
  pt("dsp-sp", "discharge_air_pressure_setpoint"),
  pt("oad", "outside_damper_cmd"),
  pt("chw", "chilled_water_valve_cmd"),
  pt("preheat", "preheat_valve_cmd"),
  pt("filter", "filter_pressure_sensor"),
  pt("freeze", "freeze_sensor"),
];

/**
 * A packaged AHU's points, as STM's L-AC-1 has them: DX
 * cooling and heating by capacity, a filter's state with its
 * alarm, and the space it serves.
 */
const PACKAGED = [
  pt("oat", "outside_air_temp_sensor", { modifier: "effective" }),
  pt("dat", "discharge_air_temp_sensor", { modifier: "effective" }),
  pt("mat", "mixed_air_temp_sensor"),
  pt("rat", "return_air_temp_sensor"),
  pt("sf", "fan_run_sensor"),
  pt("sf-alarm", "fan_run_sensor", { modifier: "alarm" }),
  pt("sf-speed", "supply_fan_speed_cmd"),
  pt("oad", "outside_damper_cmd"),
  pt("cool", "cool_cmd"),
  pt("heat", "heat_cmd"),
  pt("filter", "filter_sensor"),
  pt("filter-hours", "filter_sensor", { modifier: "runtime" }),
  pt("filter-alarm", "filter_sensor", { modifier: "alarm" }),
  pt("dsp", "discharge_air_pressure_sensor", { modifier: "effective" }),
  pt("dsp-high", "discharge_air_pressure_sensor", { limit: "max", modifier: "alarm" }),
  pt("temp", "zone_air_temp_sensor", { modifier: "effective" }),
  pt("sp", "zone_air_temp_setpoint", { modifier: "effective" }),
];

/** A DOAS's points: outside air only, so no return duct. */
const OUTSIDE_ONLY = [
  pt("oat", "outside_air_temp_sensor"),
  pt("sf", "fan_run_sensor"),
  pt("chw", "chilled_water_valve_cmd"),
  pt("hw", "hot_water_valve_cmd"),
  pt("dat", "discharge_air_temp_sensor"),
];

/** Rows of an AHU with a return duct. */
const RET = 1;
const SUPPLY = 3;

/** Return the tiles of `s` in row `r` as [col, name]. */
function cells(s: Schematic, r: number): [number, string][] {
  return s.tiles.filter((t) => t.row === r).sort((a, b) => a.col - b.col).map((t) => [t.col, t.tile]);
}

/** Return the tags of `s` in row `r` as [col, point name]. */
function tagsIn(s: Schematic, r: number, points: Omit<SourceMapPoint, "id">[]): [number, string][] {
  return s.tags.filter((t) => t.row === r).sort((a, b) => a.col - b.col)
    .map((t) => [t.col, points[Number(t.pointId.split(".")[2]) - 1].name]);
}

describe("BlockTileLayout for an AHU", () => {
  test("draws its supply parts in the order air reaches them, past the mixing box", () => {
    const s = layout(BUILT_UP, "mech.ahu")!;
    const parts = s.tiles.filter((t) => t.row === SUPPLY && !["duct", "duct-end", "probe"].includes(t.tile));
    assert.deepEqual(parts.map((t) => [t.col, t.tile, t.tone]), [
      [3, "damper", "outside"],
      [9, "filter", "supply"],
      [12, "coil", "heat"],
      [15, "coil", "cool"],
      [18, "fan", "run"],
    ]);
    const mix = s.tiles.find((t) => t.tile === "mixing-box")!;
    assert.deepEqual([mix.col, mix.row], [5, RET]);
    assert.deepEqual([s.title, s.cols, s.rows], ["Supply and return air", 24, 5]);
  });

  test("tags its supply parts above the supply duct, and its sensors below", () => {
    const s = layout(BUILT_UP, "mech.ahu")!;
    assert.deepEqual(tagsIn(s, 2, BUILT_UP), [[3, "oad"], [9, "filter"], [12, "preheat"], [15, "chw"], [18, "sf-speed"]]);
    assert.deepEqual(tagsIn(s, 4, BUILT_UP), [[6, "mat"], [19, "dat"], [22, "dsp"]]);
  });

  test("runs its return duct right to left above, with its tags above it", () => {
    const s = layout(BUILT_UP, "mech.ahu")!;
    const ret = s.tiles.filter((t) => t.row === RET && t.tile !== "mixing-box");
    assert.ok(ret.filter((t) => t.tile !== "probe" && t.col !== 23).every((t) => t.reverse));
    assert.deepEqual(cells(s, RET).filter(([, t]) => t !== "duct"), [
      [0, "duct-end"], [5, "mixing-box"], [19, "fan"], [22, "probe"], [23, "duct-end"],
    ]);
    assert.equal(s.tiles.find((t) => t.tile === "probe" && t.row === RET)?.turn, 180);
    assert.deepEqual(tagsIn(s, 0, BUILT_UP), [[19, "rf-speed"], [22, "rat"]]);
  });

  test("air takes the outside, return, mixed, then discharge temperature", () => {
    const points = PACKAGED;
    const s = layout(points, "mech.ahu")!;
    const air = (col: number, r = SUPPLY) => s.tiles.find((t) => t.col === col && t.row === r && t.tile !== "probe"
      && t.tile !== "alarm")?.slots.air;
    assert.equal(air(1), id(points, "oat"));
    assert.equal(air(5, RET), id(points, "rat"));
    assert.equal(air(7), id(points, "mat"));
    assert.equal(air(12), id(points, "dat"));
    assert.equal(air(10, RET), id(points, "rat"));
  });

  test("draws a packaged unit's DX cooling and heating as coils", () => {
    const s = layout(PACKAGED, "mech.ahu")!;
    assert.deepEqual(tagsIn(s, 2, PACKAGED), [[3, "oad"], [9, "filter"], [12, "cool"], [15, "heat"], [18, "sf-speed"]]);
  });

  test("shows no space, even with a zone temperature, as it feeds none", () => {
    const s = layout(PACKAGED, "mech.ahu")!;
    assert.equal(s.tiles.find((t) => t.tile === "space"), undefined);
    assert.equal(s.cols, 24);
  });

  test("badges the filter, the fan, and the duct static for their alarms", () => {
    const s = layout(PACKAGED, "mech.ahu")!;
    const alarms = s.tiles.filter((t) => t.tile === "alarm").map((t) => [t.col, t.slots.main]);
    assert.deepEqual(alarms, [
      [9, id(PACKAGED, "filter-alarm")],
      [18, id(PACKAGED, "sf-alarm")],
      [22, id(PACKAGED, "dsp-high")],
    ]);
  });

  test("a mixing box shows its return damper only if it has one, tagged beside it", () => {
    const points = [...BUILT_UP, pt("rad", "return_damper_cmd")];
    const s = layout(points, "mech.ahu")!;
    assert.deepEqual(s.tiles.find((t) => t.tile === "mixing-box")!.slots,
      { main: id(points, "sf"), damper: id(points, "rad"), air: id(points, "rat") });
    assert.deepEqual(tagsIn(s, 2, points).find(([, n]) => n === "rad"), [6.5, "rad"]);
    assert.equal(layout(BUILT_UP, "mech.ahu")!.tiles.find((t) => t.tile === "mixing-box")!.slots.damper, undefined);
  });

  test("an exhaust damper goes on the return duct, over the outside damper", () => {
    const points = [...BUILT_UP, pt("ead", "exhaust_damper_cmd")];
    const s = layout(points, "mech.ahu")!;
    assert.deepEqual(cells(s, RET).find(([c]) => c === 3), [3, "damper"]);
    assert.deepEqual(tagsIn(s, 0, points)[0], [3, "ead"]);
  });

  test("one with only outside air has no return duct or mixing box", () => {
    const s = layout(OUTSIDE_ONLY, "mech.doas")!;
    assert.deepEqual([s.title, s.rows], ["Supply air", 3]);
    assert.deepEqual(row(s, LANE, (t) => !isOverlay(t)), [
      "duct-end", "duct",
      "duct", "coil", "duct",
      "duct", "coil", "duct",
      "duct", "fan", "duct",
      "duct-end",
    ]);
    assert.ok(s.tiles.every((t) => t.row === LANE));
  });

  test("tags in a row are three cells apart, but the return damper's is nearer", () => {
    const cases = [BUILT_UP, PACKAGED, OUTSIDE_ONLY, [...BUILT_UP, pt("rad", "return_damper_cmd"),
      pt("ead", "exhaust_damper_cmd")], [pt("rat", "return_air_temp_sensor"), pt("rf", "return_fan_run_cmd")]];
    for (const points of cases) {
      const s = layout(points, "mech.ahu")!;
      for (const a of s.tags) {
        for (const b of s.tags) {
          const near = a.label === "Return damper" || b.label === "Return damper" ? 2 : 3;
          if (a !== b && a.row === b.row) assert.ok(Math.abs(a.col - b.col) >= near, JSON.stringify([a, b]));
        }
      }
    }
  });

  test("every schematic it lays out draws with Astra's tiles", () => {
    const tiles = JSON.parse(readFileSync(new URL("../../schematics/tiles.json", import.meta.url), "utf8")) as TileSet;
    for (const points of [BUILT_UP, PACKAGED, OUTSIDE_ONLY, []]) {
      assert.doesNotThrow(() => drawSchematic(layout(points, "mech.ahu")!, tiles));
    }
  });
});
