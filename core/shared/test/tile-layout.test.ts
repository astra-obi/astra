// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { drawSchematic, type Schematic } from "../src/internal/schematic.ts";
import type { TileSet } from "../src/internal/tile.ts";
import { BlockTileLayout } from "../src/internal/tile-layout.ts";
import type { SourceMapPoint, System } from "../src/model.ts";
import { Proj } from "../src/proj.ts";

/** Return a point named `name`, of type `type`, with `props`. */
function pt(name: string, type: string, props: Record<string, string> = {}): Omit<SourceMapPoint, "id"> {
  return { name, type, addr: "av.1", kind: "num", writable: false, props };
}

/** An asset of the test project other than the one laid out. */
interface Other {
  /** Its id. */
  id: string;

  /** Its name. */
  name: string;

  /** Its Novant type. */
  type: string;

  /** Ids of the assets that feed it. */
  fedBy?: string[];

  /** Ids of the systems that feed it as a whole. */
  fedBySystems?: string[];

  /** Its props, such as `fluid_loop`. */
  props?: Record<string, string>;

  /**
   * Its points, if any, on a source whose id has the number of
   * its own: "s.3" for asset "a.3".
   */
  points?: Omit<SourceMapPoint, "id">[];
}

/** The systems of the test project, and which feed "a.1". */
interface SystemOpts {
  /** Its systems. */
  systems?: System[];

  /** Ids of the systems that feed "a.1" as a whole. */
  fedBySystems?: string[];
}

/**
 * Return system `id`, named `name`, of `assetIds`: one of water
 * whose loop is `prop`, or of air whose stream is `prop`.
 */
function sys(id: string, name: string, type: "air" | "water", assetIds: string[], prop?: string): System {
  const props = prop === undefined ? {} : { [type === "water" ? "fluid_loop" : "air_stream"]: prop };
  return { id, name, type, assetIds, fedBySystemIds: [], feedsSystemIds: [], feedsSpaceIds: [], props };
}

/**
 * Return the schematic of asset "a.1", a VAV unless `type` says
 * otherwise, with `points`, which serves a space named "Room
 * 101". Its points get ids "s.1.1" on. It is fed by `fedBy`, of
 * the project's `others`, and named `name`. The project has the
 * systems `opts` says.
 */
function layout(points: Omit<SourceMapPoint, "id">[], type = "mech.vav", others: Other[] = [],
  fedBy = others.map((o) => o.id), name = "VAV-1", opts: SystemOpts = {}): Schematic | undefined {
  const proj = testProj(points, type, others, fedBy, name, opts);
  return new BlockTileLayout().layout(proj, proj.asset("a.1")!);
}

/** Return the schematic of system `id` of `proj`. */
function systemLayout(proj: Proj, id: string): Schematic | undefined {
  return new BlockTileLayout().layoutSystem(proj, proj.system(id)!);
}

/**
 * Return the test project `layout` lays asset "a.1" out from,
 * as it says.
 */
function testProj(points: Omit<SourceMapPoint, "id">[], type: string, others: Other[], fedBy: string[],
  name: string, { systems = [], fedBySystems = [] }: SystemOpts = {}): Proj {
  const inSystems = (id: string) => systems.filter((s) => s.assetIds.includes(id)).map((s) => s.id);
  return new Proj({
    meta: { id: 1, name: "Test", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [],
    spaces: [{ id: "sp.1", name: "Room 101", type: "room", parentZoneIds: [], containsAssetIds: [],
      fedByAssetIds: ["a.1"], fedBySystemIds: [], props: {} }],
    systems,
    assets: [
      { id: "a.1", name, type,
        parentZoneIds: [], parentSystemIds: inSystems("a.1"), fedByAssetIds: fedBy, fedBySystemIds: fedBySystems,
        sourceIds: ["s.1"], props: {} },
      ...others.map((o) => ({ id: o.id, name: o.name, type: o.type,
        parentZoneIds: [], parentSystemIds: inSystems(o.id), fedByAssetIds: o.fedBy ?? [],
        fedBySystemIds: o.fedBySystems ?? [],
        sourceIds: o.points === undefined ? [] : [`s.${o.id.slice(2)}`], props: o.props ?? {} })),
    ],
    sources: [{ id: "s.1", name: "VAV-1", type: "bacnet", addr: "", enabled: true, bound: true,
      sourceMapId: "sm.1" },
    ...others.flatMap((o) => o.points === undefined ? [] : [{ id: `s.${o.id.slice(2)}`, name: o.name,
      type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: `sm.${o.id.slice(2)}` }])],
    sourceMaps: [{ id: "sm.1", name: "VAV", points: points.map((p, i) => ({ ...p, id: i + 1 })) },
      ...others.flatMap((o) => o.points === undefined ? [] : [{ id: `sm.${o.id.slice(2)}`, name: o.name,
        points: o.points.map((p, i) => ({ ...p, id: i + 1 })) }])],
  });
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
    assert.deepEqual([space.col, space.row, space.label, space.labelIcon], [10, LANE, "Room 101", "door"]);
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

  test("a CAV is laid out as a VAV is", () => {
    assert.deepEqual(layout(TRANE, "mech.cav"), layout(TRANE));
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
const SUPPLY = 4;

/** Return the tiles of `s` in row `r` as [col, name]. */
function cells(s: Schematic, r: number): [number, string][] {
  return s.tiles.filter((t) => t.row === r).sort((a, b) => a.col - b.col).map((t) => [t.col, t.tile]);
}

/** Return the tags of `s` in row `r` as [col, point name]. */
function tagsIn(s: Schematic, r: number, points: Omit<SourceMapPoint, "id">[]): [number, string][] {
  return s.tags.filter((t) => t.row === r).sort((a, b) => a.col - b.col)
    .map((t) => [t.col, points[Number(t.pointId!.split(".")[2]) - 1].name]);
}

describe("BlockTileLayout for an AHU", () => {
  test("draws its supply parts in the order air reaches them, past the mixing box", () => {
    const s = layout(BUILT_UP, "mech.ahu")!;
    const parts = s.tiles.filter((t) => t.row === SUPPLY && !["duct", "duct-end", "probe"].includes(t.tile));
    assert.deepEqual(parts.map((t) => [t.col, t.tile, t.tone]), [
      [2, "damper", "outside"],
      [6, "filter", "supply"],
      [8, "coil", "heat"],
      [10, "coil", "cool"],
      [12, "fan", "supply"],
    ]);
    const mix = s.tiles.find((t) => t.tile === "mixing-box")!;
    assert.deepEqual([mix.col, mix.row], [4, RET]);
    assert.deepEqual([s.title, s.cols, s.rows], ["Supply and return air", 18, 6]);
  });

  test("tags its supply parts above the supply duct, and its sensors below", () => {
    const s = layout(BUILT_UP, "mech.ahu")!;
    assert.deepEqual(tagsIn(s, 3, BUILT_UP), [[2, "oad"], [6, "filter"], [8, "preheat"], [10, "chw"], [12, "sf-speed"]]);
    assert.deepEqual(tagsIn(s, 5, BUILT_UP), [[4, "mat"], [14, "dat"], [16, "dsp"]]);
  });

  test("runs its return duct right to left above, its fan flipped to face that way, with its tags above it", () => {
    const s = layout(BUILT_UP, "mech.ahu")!;
    const ret = s.tiles.filter((t) => t.row === RET && t.tile !== "mixing-box");
    assert.ok(ret.filter((t) => !["probe", "fan"].includes(t.tile) && t.col !== 17).every((t) => t.reverse));
    const fan = ret.find((t) => t.tile === "fan")!;
    assert.deepEqual([fan.flip, fan.reverse, fan.tone], [true, undefined, "return"]);
    assert.deepEqual(cells(s, RET).filter(([, t]) => t !== "duct"), [
      [0, "duct-end"], [4, "mixing-box"], [13, "fan"], [16, "probe"], [17, "duct-end"],
    ]);
    assert.equal(s.tiles.find((t) => t.tile === "probe" && t.row === RET)?.turn, 180);
    assert.deepEqual(tagsIn(s, 0, BUILT_UP), [[13, "rf-speed"], [16, "rat"]]);
  });

  test("air takes the outside, return, mixed, then discharge temperature", () => {
    const points = PACKAGED;
    const s = layout(points, "mech.ahu")!;
    const air = (col: number, r = SUPPLY) => s.tiles.find((t) => t.col === col && t.row === r && t.tile !== "probe"
      && t.tile !== "alarm")?.slots.air;
    assert.equal(air(1), id(points, "oat"));
    assert.equal(air(4, RET), id(points, "rat"));
    assert.equal(air(7), id(points, "mat"));
    assert.equal(air(12), id(points, "dat"));
    assert.equal(air(10, RET), id(points, "rat"));
  });

  test("draws a packaged unit's DX cooling and heating as coils", () => {
    const s = layout(PACKAGED, "mech.ahu")!;
    assert.deepEqual(tagsIn(s, 3, PACKAGED), [[3, "oad"], [7, "filter"], [9, "cool"], [11, "heat"], [13, "sf-speed"]]);
  });

  test("shows no space, even with a zone temperature, as it feeds none", () => {
    const s = layout(PACKAGED, "mech.ahu")!;
    assert.equal(s.tiles.find((t) => t.tile === "space"), undefined);
    assert.equal(s.cols, 19);
  });

  test("badges the filter, the fan, and the duct static for their alarms", () => {
    const s = layout(PACKAGED, "mech.ahu")!;
    const alarms = s.tiles.filter((t) => t.tile === "alarm").map((t) => [t.col, t.slots.main]);
    assert.deepEqual(alarms, [
      [7, id(PACKAGED, "filter-alarm")],
      [13, id(PACKAGED, "sf-alarm")],
      [17, id(PACKAGED, "dsp-high")],
    ]);
  });

  test("a mixing box shows its return damper only if it has one, tagged beside it between the ducts", () => {
    const points = [...BUILT_UP, pt("rad", "return_damper_cmd")];
    const s = layout(points, "mech.ahu")!;
    assert.deepEqual(s.tiles.find((t) => t.tile === "mixing-box")!.slots,
      { main: id(points, "sf"), damper: id(points, "rad"), air: id(points, "rat") });
    const rad = s.tags.find((t) => t.label === "Return Damper")!;
    assert.deepEqual([rad.col, rad.row, rad.align], [5, 2, "left"]);
    assert.deepEqual(tagsIn(s, 2, points), [[5, "rad"]]);
    assert.deepEqual(tagsIn(s, 3, points).map(([c]) => c), tagsIn(layout(BUILT_UP, "mech.ahu")!, 3, BUILT_UP).map(([c]) => c));
    assert.equal(layout(BUILT_UP, "mech.ahu")!.tiles.find((t) => t.tile === "mixing-box")!.slots.damper, undefined);
  });

  test("an exhaust damper goes on the return duct, over the outside damper", () => {
    const points = [...BUILT_UP, pt("ead", "exhaust_damper_cmd")];
    const s = layout(points, "mech.ahu")!;
    assert.deepEqual(cells(s, RET).find(([c]) => c === 2), [2, "damper"]);
    assert.deepEqual(tagsIn(s, 0, points)[0], [2, "ead"]);
  });

  test("a length of duct comes between each part and probe on the supply duct, but mixed air is under the riser", () => {
    const s = layout(PACKAGED, "mech.ahu")!;
    assert.deepEqual(tagsIn(s, 5, PACKAGED), [[1, "oat"], [5, "mat"], [15, "dat"], [17, "dsp"]]);
    assert.deepEqual(tagsIn(s, 3, PACKAGED).slice(0, 2), [[3, "oad"], [7, "filter"]]);
    for (const [points, type] of [[BUILT_UP, "mech.ahu"], [PACKAGED, "mech.ahu"], [OUTSIDE_ONLY, "mech.doas"]] as const) {
      const laid = layout(points, type)!;
      const lane = laid.rows === 3 ? LANE : SUPPLY;
      const used = [...new Set(laid.tiles.filter((t) => (t.row === lane || t.tile === "mixing-box")
        && !["duct", "duct-end", "alarm"].includes(t.tile)).map((t) => t.col))].sort((a, b) => a - b);
      for (let i = 1; i < used.length; i++) assert.ok(used[i] - used[i - 1] >= 2, `${type} ${used}`);
    }
  });

  test("with a coil first, it goes three cells past the mixed air probe, so its link has room", () => {
    const points = [pt("rat", "return_air_temp_sensor"), pt("mat", "mixed_air_temp_sensor"),
      pt("hw", "hot_water_valve_cmd")];
    const s = layout(points, "mech.ahu")!;
    assert.deepEqual([s.tiles.find((t) => t.tile === "mixing-box")!.col, s.tiles.find((t) => t.tile === "coil")!.col],
      [2, 5]);
  });

  test("one with only outside air has no return duct or mixing box", () => {
    const s = layout(OUTSIDE_ONLY, "mech.doas")!;
    assert.deepEqual([s.title, s.rows], ["Supply air", 3]);
    assert.deepEqual(row(s, LANE, (t) => !isOverlay(t)), [
      "duct-end", "duct",
      "duct", "coil", "duct",
      "coil", "duct",
      "fan", "duct",
      "duct", "duct-end",
    ]);
    assert.ok(s.tiles.every((t) => t.row === LANE));
  });

  test("tags in a row are as far apart as their captions need, but the return damper's is nearer", () => {
    const cases = [BUILT_UP, PACKAGED, OUTSIDE_ONLY, [...BUILT_UP, pt("rad", "return_damper_cmd"),
      pt("ead", "exhaust_damper_cmd")], [pt("rat", "return_air_temp_sensor"), pt("rf", "return_fan_run_cmd")]];
    const short = ["Filter", "Preheat", "Cooling", "Heating", "Supply Fan", "Discharge Air", "Duct Static"];
    const need = (label: string) => short.includes(label) ? 2 : 3;
    for (const points of cases) {
      const s = layout(points, "mech.ahu")!;
      for (const a of s.tags) {
        for (const b of s.tags) {
          const near = a.label === "Return Damper" || b.label === "Return Damper" ? 2
            : Math.ceil((need(a.label) + need(b.label)) / 2);
          if (a !== b && a.row === b.row) assert.ok(Math.abs(a.col - b.col) >= near, JSON.stringify([a, b]));
        }
      }
    }
  });

  test("puts parts with short captions two cells apart, and the duct static two past the discharge air", () => {
    const s = layout(PACKAGED, "mech.ahu")!;
    const at = (label: string) => s.tags.find((t) => t.label === label)!.col;
    assert.deepEqual([at("Cooling") - at("Filter"), at("Heating") - at("Cooling"), at("Supply Fan") - at("Heating"),
      at("Duct Static") - at("Discharge Air")], [2, 2, 2, 2]);
  });

  test("names what it serves just past its outlet", () => {
    const vavs: Other[] = ["VAV-3", "VAV-1", "VAV-2"].map((name, i) =>
      ({ id: `a.${i + 2}`, name, type: "mech.vav", fedBy: ["a.1"] }));
    const s = layout(BUILT_UP, "mech.ahu", vavs, [], "AHU-1")!;
    assert.deepEqual(cells(s, SUPPLY).slice(-2), [[17, "duct-end"], [18, "loads"]]);
    const loads = s.tiles.find((t) => t.tile === "loads")!;
    assert.deepEqual([loads.label, loads.assetIds, s.cols], ["Serves (3)", ["a.3", "a.4", "a.2"], 22]);
  });

  test("names nothing past its outlet if nothing hangs under it", () => {
    const s = layout(BUILT_UP, "mech.ahu")!;
    assert.equal(s.tiles.some((t) => t.tile === "loads"), false);
  });

  test("every schematic it lays out draws with Astra's tiles", () => {
    const tiles = JSON.parse(readFileSync(new URL("../../schematics/tiles.json", import.meta.url), "utf8")) as TileSet;
    const vav: Other = { id: "a.2", name: "VAV-1", type: "mech.vav", fedBy: ["a.1"] };
    for (const points of [BUILT_UP, PACKAGED, OUTSIDE_ONLY, []]) {
      assert.doesNotThrow(() => drawSchematic(layout(points, "mech.ahu")!, tiles));
      assert.doesNotThrow(() => drawSchematic(layout(points, "mech.ahu", [vav], [])!, tiles));
    }
  });
});

/**
 * Outside air as STM has it: a heat wheel, with an outside air
 * fan pulling outside air through it to the AHU laid out, and a
 * relief fan pulling the building's air through its other side.
 */
const OUTSIDE_AIR: Other[] = [
  { id: "a.2", name: "OAF-1", type: "mech.fan", fedBy: ["a.3"], props: { air_stream: "outside" }, points: [
    pt("oaf", "fan_run_sensor"), pt("oaf-speed", "fan_speed_cmd"), pt("oaf-fail", "fan_run_sensor",
      { modifier: "alarm" }),
  ] },
  { id: "a.3", name: "ERW-1", type: "mech.heat_wheel", points: [
    pt("erw", "heat_wheel_run_sensor"), pt("erw-dat", "discharge_air_temp_sensor"),
    pt("erw-rat", "return_air_temp_sensor"), pt("erw-eat", "exhaust_air_temp_sensor"),
  ] },
  { id: "a.4", name: "EF-1", type: "mech.fan", fedBy: ["a.3"], props: { air_stream: "relief" }, points: [
    pt("ef", "fan_run_sensor"), pt("ef-speed", "fan_speed_cmd"),
  ] },
];

/**
 * A return main, as STM's L-RA-1 is: a duct with no points,
 * bringing the building's air back to what it feeds.
 */
const RETURN_MAIN: Other = { id: "a.9", name: "RA-1", type: "mech.duct", props: { air_stream: "return" } };

/** `OUTSIDE_AIR` with its heat wheel fed by `RETURN_MAIN`. */
const WITH_RETURN: Other[] = [...OUTSIDE_AIR.map((o) => o.id === "a.3" ? { ...o, fedBy: ["a.9"] } : o),
  RETURN_MAIN];

/** The outside air system of `OUTSIDE_AIR` and `WITH_RETURN`. */
const OA_SYSTEM = sys("sys.1", "Outside Air", "air", ["a.2", "a.3", "a.4", "a.9", "a.10"], "outside");

describe("BlockTileLayout for an AHU fed outside air", () => {
  /**
   * Return the schematic of an AHU with `PACKAGED`'s points,
   * fed by the heat wheel.
   */
  const fed = () => layout(PACKAGED, "mech.ahu", OUTSIDE_AIR, ["a.2"], "AHU-1", { systems: [OA_SYSTEM] })!;

  test("links the outside air at its inlet, named for its system", () => {
    assert.deepEqual(fed().links.map((l) => [l.label, l.feeds, l.systemId, l.assetId, l.col]),
      [["Outside Air", "air", "sys.1", "a.2", 0]]);
  });

  test("fed by the outside air system as a whole, it is drawn the same but for its link", () => {
    const s = layout(PACKAGED, "mech.ahu", OUTSIDE_AIR, [], "AHU-1",
      { systems: [OA_SYSTEM], fedBySystems: ["sys.1"] })!;
    assert.deepEqual([s.tiles, s.tags], [fed().tiles, fed().tags]);
    assert.deepEqual(s.links.map((l) => [l.label, l.systemId]), [["Outside Air", "sys.1"]]);
  });

  test("the air coming in takes the temperature it leaves the heat wheel at", () => {
    const s = fed();
    const probe = s.tiles.find((t) => t.tile === "probe" && t.col === 1)!;
    assert.equal(probe.slots.main, "s.3.2");
    assert.deepEqual(s.tags.filter((t) => t.col === 1).map((t) => [t.label, t.pointId]), [["Outside Air", "s.3.2"]]);
    assert.equal(s.tiles.find((t) => t.col === 2 && t.row === SUPPLY)!.slots.air, "s.3.2");
  });

  test("draws only its own parts", () => {
    const s = fed();
    const alone = layout(PACKAGED, "mech.ahu")!;
    assert.deepEqual(s.tiles.map((t) => t.tile), alone.tiles.map((t) => t.tile));
  });

  test("links where the main's air goes on to at its return duct's outlet, never the main itself", () => {
    const s = layout(PACKAGED, "mech.ahu", WITH_RETURN, ["a.9", "a.2"], "AHU-1", { systems: [OA_SYSTEM] })!;
    assert.deepEqual(s.links.map((l) => [l.label, l.systemId, l.assetId, l.col, l.row]), [
      ["Outside Air", "sys.1", "a.2", 0, SUPPLY], ["Outside Air", "sys.1", "a.3", 0, RET],
    ]);
    assert.deepEqual(cells(s, RET), cells(layout(PACKAGED, "mech.ahu")!, RET));
  });

  test("a main that feeds only air handlers goes on to nothing past the outlet", () => {
    const both = { systems: [sys("sys.2", "AHU-1", "air", ["a.1"]), sys("sys.3", "AHU-2", "air", ["a.5"])] };
    const ahu: Other = { id: "a.5", name: "AHU-2", type: "mech.ahu", fedBy: ["a.9"] };
    assert.deepEqual(layout(PACKAGED, "mech.ahu", [RETURN_MAIN, ahu], ["a.9"], "AHU-1", both)!.links, []);
  });

  test("with an exhaust damper, its return air goes out past it, not on along the main", () => {
    const points = [...BUILT_UP, pt("ead", "exhaust_damper_cmd")];
    assert.deepEqual(layout(points, "mech.ahu", WITH_RETURN, ["a.9"])!.links, []);
  });

  test("fed by a return main, it draws with Astra's tiles", () => {
    const tiles = JSON.parse(readFileSync(new URL("../../schematics/tiles.json", import.meta.url), "utf8")) as TileSet;
    for (const points of [BUILT_UP, PACKAGED]) {
      assert.doesNotThrow(() => drawSchematic(layout(points, "mech.ahu", [RETURN_MAIN])!, tiles));
    }
  });
});

/**
 * Return the schematic of the outside air of a test project:
 * `others`, serving AHU "a.1", with `PACKAGED`'s points, fed by
 * "a.2", and `more` AHUs fed so, each with an outside damper.
 */
function outsideAir(more = 1, others = OUTSIDE_AIR): Schematic {
  const ahus: Other[] = Array.from({ length: more }, (_, i) => ({ id: `a.${5 + i}`, name: `AHU-${2 + i}`,
    type: "mech.ahu", fedBy: ["a.2"], points: [pt("oad", "outside_damper_cmd")] }));
  const proj = testProj(PACKAGED, "mech.ahu", [...others, ...ahus], ["a.2"], "AHU-1", { systems: [OA_SYSTEM] });
  return systemLayout(proj, "sys.1")!;
}

/** Rows of outside air with a heat wheel. */
const RELIEF = 1;
const OA = 4;

/**
 * Return the tags of `s` in row `r` as [col, label, asset,
 * point].
 */
function named(s: Schematic, r: number): [number, string, string | undefined, string | undefined][] {
  return s.tags.filter((t) => t.row === r).sort((a, b) => a.col - b.col)
    .map((t) => [t.col, t.label, t.assetId, t.pointId]);
}

describe("BlockTileLayout for outside air", () => {
  test("its supply runs through the heat wheel, then the fan pulling air through it", () => {
    const s = outsideAir();
    const wheel = s.tiles.find((t) => t.tile === "wheel")!;
    assert.deepEqual([wheel.col, wheel.row, wheel.tone, wheel.slots.main], [7, RELIEF, "outside", "s.3.1"]);
    assert.deepEqual(cells(s, OA).filter(([, t]) => !t.startsWith("duct") && t !== "alarm" && t !== "probe"),
      [[10, "fan"]]);
    assert.ok(cells(s, OA).every(([c]) => c !== 7));
    assert.deepEqual(named(s, 3), [[10, "OAF-1", "a.2", "s.2.2"]]);
    assert.equal(s.title, "Outside Air");
  });

  test("the building's air runs right to left above, through the wheel, then the relief fan, flipped", () => {
    const s = outsideAir();
    assert.deepEqual(cells(s, RELIEF).filter(([, t]) => t !== "duct"), [
      [0, "duct-end"], [1, "probe"], [4, "fan"], [7, "wheel"], [10, "probe"], [11, "duct-end"],
    ]);
    const fan = s.tiles.find((t) => t.tile === "fan" && t.row === RELIEF)!;
    assert.deepEqual([fan.flip, fan.reverse, fan.tone, fan.slots.main], [true, undefined, "exhaust", "s.4.1"]);
    const ducts = s.tiles.filter((t) => t.row === RELIEF && t.tile.startsWith("duct"));
    assert.ok(ducts.every((t) => (t.reverse ?? false) === (t.col !== 11) && t.runs?.join() === "s.4.1"));
    assert.equal(ducts.find((t) => t.col === 11)!.turn, 180);
    assert.deepEqual([2, 9].map((c) => ducts.find((t) => t.col === c)!.tone), ["exhaust", "return"]);
  });

  test("tags what the wheel does to each stream, and names each asset as a link", () => {
    const s = outsideAir();
    assert.deepEqual(named(s, 0), [[1, "Exhaust Air", undefined, "s.3.4"], [4, "EF-1", "a.4", "s.4.2"],
      [7, "ERW-1", "a.3", undefined], [10, "Return Air", undefined, "s.3.3"]]);
    assert.deepEqual(named(s, 5), [[1, "Outside Air", undefined, id(PACKAGED, "oat")],
      [8, "Discharge Air", undefined, "s.3.2"]]);
  });

  test("each stream takes its temperature before and past the wheel", () => {
    const s = outsideAir();
    const air = (col: number, r: number) => s.tiles.find((t) => t.col === col && t.row === r
      && t.tile.startsWith("duct"))!.slots.air;
    assert.deepEqual([air(2, OA), air(8, OA), air(16, 6), air(9, RELIEF), air(2, RELIEF)],
      [id(PACKAGED, "oat"), "s.3.2", "s.3.2", "s.3.3", "s.3.4"]);
  });

  test("branches down to each air handler it serves, named as a link, with its outside damper", () => {
    const s = outsideAir();
    assert.deepEqual(cells(s, OA).filter(([c]) => c >= 12), [[12, "duct"], [13, "duct-tee"], [14, "duct"],
      [15, "duct"], [16, "duct-elbow"]]);
    for (const col of [13, 16]) {
      assert.deepEqual(s.tiles.filter((t) => t.col === col && t.row > OA).map((t) => [t.row, t.tile, t.turn,
        t.reverse]), [[5, "duct", 90, undefined], [6, "duct-end", 270, true]]);
    }
    assert.deepEqual(named(s, 7), [[13, "AHU-1", "a.1", id(PACKAGED, "oad")], [16, "AHU-2", "a.5", "s.5.1"]]);
    assert.deepEqual([s.cols, s.rows], [18, 8]);
  });

  test("draws no duct, though the air is followed through it, and no return main", () => {
    const ducted: Other[] = [...WITH_RETURN.map((o) => o.id === "a.2" ? { ...o, fedBy: ["a.10"] } : o),
      { id: "a.10", name: "OAD-1", type: "mech.duct", fedBy: ["a.3"], props: { air_stream: "outside" } }];
    const plain = outsideAir();
    for (const s of [outsideAir(1, WITH_RETURN), outsideAir(1, ducted)]) {
      assert.deepEqual([s.tiles, s.tags, s.links], [plain.tiles, plain.tags, []]);
    }
  });

  test("serving more than four, it ends beside a tile naming them, which lists them all", () => {
    const s = outsideAir(4);
    assert.deepEqual(cells(s, OA).slice(-2), [[13, "duct-end"], [14, "loads"]]);
    const loads = s.tiles.find((t) => t.tile === "loads")!;
    assert.deepEqual([loads.label, loads.assetIds?.length], ["Serves (5)", 5]);
    assert.ok(s.tiles.every((t) => t.row <= OA));
  });

  test("its supply flows while its fan runs, and each part shows its alarm", () => {
    const s = outsideAir();
    assert.ok(s.tiles.filter((t) => t.row >= OA && t.tile.startsWith("duct")).every((t) => t.runs?.join() === "s.2.1"));
    assert.deepEqual(s.tiles.filter((t) => t.tile === "alarm").map((t) => [t.col, t.slots.main]), [[10, "s.2.3"]]);
  });

  test("with no heat wheel, it is one duct", () => {
    const s = outsideAir(1, [OUTSIDE_AIR[0]].map((o) => ({ ...o, fedBy: [] })));
    assert.deepEqual(cells(s, 1).filter(([, t]) => !t.startsWith("duct") && t !== "alarm" && t !== "probe"),
      [[3, "fan"]]);
    assert.deepEqual([s.rows, named(s, 0)], [5, [[3, "OAF-1", "a.2", "s.2.2"]]]);
  });

  test("tags in a row stay three cells apart, and it draws with Astra's tiles", () => {
    const tiles = JSON.parse(readFileSync(new URL("../../schematics/tiles.json", import.meta.url), "utf8")) as TileSet;
    const cases = [outsideAir(), outsideAir(4), outsideAir(1, WITH_RETURN),
      outsideAir(1, [OUTSIDE_AIR[0]].map((o) => ({ ...o, fedBy: [] })))];
    for (const s of cases) {
      for (const a of s.tags) {
        for (const b of s.tags) {
          if (a !== b && a.row === b.row) assert.ok(Math.abs(a.col - b.col) >= 3, JSON.stringify([a, b]));
        }
      }
      assert.doesNotThrow(() => drawSchematic(s, tiles));
    }
  });
});

/** Return an on or off point named `name`, of type `type`. */
function onOff(name: string, type: string): Omit<SourceMapPoint, "id"> {
  return { ...pt(name, type), kind: "bool" };
}

/** Return a number point `name`, of type `type`, in `unit`. */
function num(name: string, type: string, unit: string): Omit<SourceMapPoint, "id"> {
  return { ...pt(name, type), unit };
}

/** A chilled water pump's points, as Lumon has them. */
const PUMP = [
  onOff("Pump Command", "pump_run_cmd"),
  onOff("Pump Status", "pump_run_sensor"),
  num("Pump Speed", "pump_speed_cmd", "%"),
  num("CHW Differential Pressure", "chilled_water_diff_pressure_sensor", "psi"),
];

/** A chiller's points, as Lumon has them. */
const CHILLER = [
  onOff("Chiller Enable", "enable_cmd"),
  onOff("Chiller Status", "run_sensor"),
  num("CHW Supply Temp", "leaving_chilled_water_temp_sensor", "°F"),
  num("CHW Supply Temp Setpoint", "leaving_chilled_water_temp_setpoint", "°F"),
  num("CHW Return Temp", "entering_chilled_water_temp_sensor", "°F"),
  num("Chiller Load", "load_sensor", "%"),
  onOff("Chiller Alarm", "alarm_sensor"),
];

/** An IAQ sensor's points, as Lumon has them. */
const IAQ = [
  num("Temperature", "air_temp_sensor", "°F"),
  num("Humidity", "air_humidity_sensor", "%"),
  num("CO₂", "co2_sensor", "ppm"),
  num("PM2.5", "pm25_sensor", "μg/m³"),
  num("PM10", "pm10_sensor", "μg/m³"),
  num("TVOC", "tvoc_sensor", "ppb"),
];

/** Return the tiles of `s` along the wire, as [col, name]. */
function line(s: Schematic): [number, string][] {
  return s.tiles.filter((t) => t.row === 1 && t.tile !== "alarm").sort((a, b) => a.col - b.col)
    .map((t) => [t.col, t.tile]);
}

describe("BlockTileLayout for a board", () => {
  test("a type with no layout of its own gets a board", () => {
    assert.equal(layout(CHILLER, "mech.crac")?.title, "Status and readings");
    assert.equal(layout(IAQ, "mech.iaq")?.title, "Readings");
  });

  test("draws the device, then a wire past a tile for each reading", () => {
    const s = layout(PUMP, "generic")!;
    assert.deepEqual(line(s), [[0, "device"], [1, "wire"], [2, "wire"], [3, "gauge"], [4, "wire"], [5, "wire"],
      [6, "reading"]]);
    assert.deepEqual([s.cols, s.rows], [7, 3]);
  });

  test("the device shows its run status, tagged below it", () => {
    const s = layout(PUMP, "generic")!;
    assert.equal(s.tiles[0].slots.main, id(PUMP, "Pump Status"));
    assert.deepEqual(s.tags[0], { col: 0, row: 2, pointId: id(PUMP, "Pump Status"), label: "Pump Status",
      align: "top" });
  });

  test("readings' tags take turns above and below the wire", () => {
    const s = layout(IAQ, "mech.iaq")!;
    assert.deepEqual(s.tags.map((t) => [t.col, t.row, t.align]), [
      [3, 0, "bottom"], [6, 2, "top"], [9, 0, "bottom"], [12, 2, "top"], [15, 0, "bottom"], [18, 2, "top"],
    ]);
  });

  test("an on or off point is a lamp, and an alarm badges the device", () => {
    const s = layout(CHILLER, "generic")!;
    assert.deepEqual(line(s).filter(([, t]) => t !== "wire").map(([, t]) => t),
      ["device", "lamp", "reading", "reading", "reading", "gauge"]);
    const alarm = s.tiles.find((t) => t.tile === "alarm")!;
    assert.deepEqual([alarm.col, alarm.slots.main], [0, id(CHILLER, "Chiller Alarm")]);
    assert.ok(!s.tags.some((t) => t.label === "Chiller Alarm"));
  });

  test("a fault badges the device too", () => {
    const points = [onOff("Fan Status", "fan_run_sensor"), onOff("VFD Fault", "fault_sensor")];
    const s = layout(points, "mech.fan")!;
    assert.deepEqual(s.tiles.filter((t) => t.tile === "alarm").map((t) => t.slots.main), [id(points, "VFD Fault")]);
    assert.equal(s.tags.length, 1);
  });

  test("shows at most six readings, and cuts a long name short", () => {
    const many = Array.from({ length: 12 }, (_, i) => num(`Reading ${i} with a very long name indeed`,
      `type_${i}_sensor`, "V"));
    const s = layout(many, "generic")!;
    assert.equal(s.tags.length, 6);
    assert.equal(s.tags[0].label, "Reading 0 with a very long…");
  });

  test("one with no points is only the device", () => {
    const s = layout([], "generic")!;
    assert.deepEqual([s.title, s.cols, s.tags.length], ["No readings", 1, 0]);
    assert.deepEqual(line(s), [[0, "device"]]);
  });

  test("every board it lays out draws with Astra's tiles", () => {
    const tiles = JSON.parse(readFileSync(new URL("../../schematics/tiles.json", import.meta.url), "utf8")) as TileSet;
    for (const points of [PUMP, CHILLER, IAQ, []]) {
      assert.doesNotThrow(() => drawSchematic(layout(points, "generic")!, tiles));
    }
  });
});

/**
 * What can feed an asset: an AHU, then plants of hot, chilled,
 * and condenser water, and an IAQ sensor.
 */
const PLANT: Other[] = [
  { id: "a.2", name: "AHU-1", type: "mech.ahu" },
  { id: "a.3", name: "HWP-1", type: "mech.pump", fedBy: ["a.4", "a.10"],
    points: [onOff("Pump Status", "pump_run_sensor")] },
  { id: "a.4", name: "B-1", type: "mech.boiler" },
  { id: "a.5", name: "HWP-2", type: "mech.pump", fedBy: ["a.4"], points: [onOff("Pump Cmd", "pump_run_cmd")] },
  { id: "a.6", name: "CHWP-1", type: "mech.pump" },
  { id: "a.7", name: "DC-1", type: "mech.dry_cooler", points: [onOff("Loop Pump A", "pump_run_sensor"),
    onOff("Loop Pump B", "pump_run_sensor"), onOff("Cooler Status", "run_sensor")] },
  { id: "a.9", name: "IAQ-1", type: "mech.iaq" },
  { id: "a.10", name: "B-2", type: "mech.boiler" },
];

/** The systems of `PLANT`. */
const PLANT_SYSTEMS = [
  sys("sys.1", "Floor 1 Air", "air", ["a.1", "a.2"]),
  sys("sys.2", "Hot Water", "water", ["a.10", "a.3", "a.4", "a.5"], "hot_water"),
  sys("sys.3", "Chilled Water", "water", ["a.6"], "chilled_water"),
  sys("sys.4", "Condenser Water", "water", ["a.7"], "condenser_water"),
];

/**
 * Return the schematic of a VAV, or an AHU if `ahu`, fed by
 * `fedBy` and by the systems `fedBySystems`, of `PLANT`.
 */
function fedFrom(fedBy: string[], fedBySystems: string[], ahu = false): Schematic {
  return layout(ahu ? PACKAGED : TRANE, ahu ? "mech.ahu" : "mech.vav", PLANT, fedBy, "VAV-1",
    { systems: PLANT_SYSTEMS, fedBySystems })!;
}

/** Return the links of `s` as [name, feeds, col, label col]. */
function links(s: Schematic): [string, string, number, number][] {
  return s.links.map((l) => [l.label, l.feeds, l.col, l.labelCol]);
}

describe("BlockTileLayout links what feeds an asset", () => {
  test("links what feeds a VAV air at its inlet, and its hot water under its reheat coil", () => {
    const s = fedFrom(["a.2"], ["sys.2"]);
    const coil = s.tiles.find((t) => t.tile === "coil")!.col;
    assert.deepEqual(links(s), [["AHU-1", "air", 0, 0], ["Hot Water", "water", coil, coil]]);
  });

  test("an air link goes to the asset that feeds the air, not to its system", () => {
    const [link] = fedFrom(["a.2"], []).links;
    assert.deepEqual([link.assetId, link.systemId], ["a.2", undefined]);
  });

  test("a water link goes to its system, and to the first by name of what makes its water", () => {
    const [link] = fedFrom([], ["sys.2"]).links;
    assert.deepEqual([link.systemId, link.assetId], ["sys.2", "a.4"]);
  });

  test("an asset fed by one in a system of water, such as its sole boiler, links that system, once", () => {
    assert.deepEqual(fedFrom(["a.4"], []).links.map((l) => l.systemId), ["sys.2"]);
    assert.deepEqual(fedFrom(["a.3", "a.5"], ["sys.2"]).links.map((l) => l.systemId), ["sys.2"]);
  });

  test("a water link has the point that says whether each of its system's pumps runs", () => {
    assert.deepEqual(fedFrom([], ["sys.2"]).links[0].pointIds, ["s.3.1", "s.5.1"]);
  });

  test("with no pumps, a water link has those of the pumps what makes its water has points for", () => {
    assert.deepEqual(fedFrom([], ["sys.4"], true).links[0].pointIds, ["s.7.1", "s.7.2"]);
  });

  test("leaves out what has nowhere to join, and what is in no system", () => {
    assert.deepEqual(fedFrom(["a.9"], ["sys.3", "sys.4"]).links, []);
    assert.deepEqual(layout(TRANE, "mech.vav", PLANT, ["a.2", "a.4"])!.links, []);
  });

  test("links an AHU's hot water to its heating coil, and chilled and condenser water to its cooling coil", () => {
    assert.deepEqual(links(fedFrom([], ["sys.2", "sys.4", "sys.3"], true)), [["Chilled Water", "water", 9, 8],
      ["Condenser Water", "water", 9, 10], ["Hot Water", "water", 11, 12]]);
  });

  test("a water link takes the tone of its water", () => {
    assert.deepEqual(fedFrom([], ["sys.2", "sys.3", "sys.4"], true).links.map((l) => [l.label, l.tone]),
      [["Chilled Water", "chilled"], ["Condenser Water", "condenser"], ["Hot Water", "hot"]]);
  });

  test("a board links nothing", () => {
    assert.deepEqual(layout(IAQ, "mech.iaq", PLANT)!.links, []);
  });
});

/** The hot water system of a plant: its boilers and pumps. */
const HOT = (others: Other[]) => sys("sys.1", "Hot Water", "water",
  ["a.1", ...others.filter((o) => ["mech.boiler", "mech.pump", "mech.unit_heater"].includes(o.type)).map((o) => o.id)],
  "hot_water");

/** Return a hot water plant laid out from asset "a.1", B-1. */
function plant(others: Other[], points = BOILER): Schematic {
  return layout(points, "mech.boiler", others, [], "B-1", { systems: [HOT(others)] })!;
}

/** A boiler's points, as Lumon has them. */
const BOILER = [
  onOff("Boiler Status", "run_sensor"),
  num("HW Supply Temp", "leaving_hot_water_temp_sensor", "°F"),
  num("HW Return Temp", "entering_hot_water_temp_sensor", "°F"),
  num("Firing Rate", "load_sensor", "%"),
  onOff("Boiler Alarm", "alarm_sensor"),
];

/** A pump's points: its status, speed, and the loop's pressure. */
const HWP = [
  onOff("Pump Status", "pump_run_sensor"),
  num("Pump Speed", "pump_speed_cmd", "%"),
  num("HW DP", "hot_water_diff_pressure_sensor", "psi"),
];

/**
 * A hot water plant with two boilers, "a.1" and B-2, and two
 * pumps, serving an AHU, a VAV, and a unit heater of its own.
 */
const TWO_BOILERS: Other[] = [
  { id: "a.2", name: "B-2", type: "mech.boiler", points: BOILER },
  { id: "a.3", name: "HWP-1", type: "mech.pump", fedBy: ["a.1", "a.2"], points: HWP },
  { id: "a.4", name: "HWP-2", type: "mech.pump", fedBy: ["a.1", "a.2"], points: HWP },
  { id: "a.5", name: "VAV-1-01", type: "mech.vav", fedBySystems: ["sys.1"] },
  { id: "a.6", name: "AHU-1", type: "mech.ahu", fedBySystems: ["sys.1"] },
  { id: "a.7", name: "CUH-1", type: "mech.unit_heater", fedBySystems: ["sys.1"] },
];

/** The same plant with only one boiler, "a.1". */
const ONE_BOILER = TWO_BOILERS.filter((o) => o.id !== "a.2");

/**
 * A tower as 1100 King has it: a boiler heating a heat pump loop
 * through a heat exchanger, a tank of domestic hot water, and a
 * make-up air unit, with systems nothing draws besides.
 */
const TOWER = testProj([onOff("Primary Pump", "pump_run_sensor")], "mech.boiler", [
  { id: "a.2", name: "FC-1", type: "mech.ct", points: [onOff("Spray Pump", "pump_run_sensor"),
    onOff("Fan 1", "fan_run_sensor")] },
  { id: "a.3", name: "HX-1", type: "mech.hx", fedBy: ["a.1"], points: [onOff("Loop Pump", "pump_run_sensor"),
    num("Loop Supply", "leaving_water_temp_sensor", "°F")] },
  { id: "a.4", name: "V-1", type: "mech.valve", fedBy: ["a.1"] },
  { id: "a.5", name: "DHW-1", type: "mech.water_heater", fedBySystems: ["sys.1"], points: [
    num("Bldg Supply", "domestic_hot_water_supply_temp_sensor", "°F"),
    num("Recirc", "domestic_hot_water_return_temp_sensor", "°F"),
  ] },
  { id: "a.6", name: "E-10", type: "mech.mau", fedBySystems: ["sys.1"] },
  { id: "a.7", name: "EF-1", type: "mech.fan", props: { air_stream: "exhaust" } },
  { id: "a.8", name: "LP-1", type: "light.panel" },
], [], "B-1", { systems: [
  sys("sys.1", "Hot Water", "water", ["a.1", "a.3", "a.4"], "hot_water"),
  sys("sys.2", "HP Loop", "water", ["a.3", "a.2"], "condenser_water"),
  sys("sys.3", "Domestic Hot Water", "water", ["a.5"], "domestic_hot_water"),
  sys("sys.4", "Exhaust", "air", ["a.7"], "exhaust"),
  sys("sys.5", "Water", "water", ["a.8"]),
  sys("sys.6", "Air", "air", ["a.7", "a.8"]),
] });

/**
 * Return what makes the pipe at `col`, `row` of `s` flow: its
 * points, joined, or for a tee, those of each arm.
 */
function flows(s: Schematic, col: number, row: number): string | Record<string, string> {
  const t = s.tiles.find((t) => t.col === col && t.row === row && t.tile.startsWith("pipe"))!;
  return t.flows === undefined ? t.runs!.join()
    : Object.fromEntries(Object.entries(t.flows).map(([arm, ids]) => [arm, ids.join()]));
}

/** Return the tiles of `s` named `names`, as [name, col, row]. */
function placed(s: Schematic, ...names: string[]): [string, number, number][] {
  return s.tiles.filter((t) => names.includes(t.tile)).map((t) => [t.tile, t.col, t.row]);
}

describe("BlockTileLayout for a plant", () => {
  test("a boiler's page shows its loop: its boilers, then its pumps, each a bank between headers", () => {
    const s = plant(TWO_BOILERS);
    assert.equal(s.title, "Hot Water");
    assert.deepEqual(placed(s, "boiler", "pump"), [["boiler", 1, 1], ["boiler", 1, 3], ["pump", 7, 1], ["pump", 7, 3]]);
    assert.deepEqual(placed(s, "pipe-tee", "pipe-elbow").filter(([, col]) => col < 10), [
      ["pipe-elbow", 0, 1], ["pipe-tee", 0, 3], ["pipe-elbow", 0, 5], ["pipe-tee", 4, 1], ["pipe-elbow", 4, 3],
      ["pipe-tee", 5, 1], ["pipe-elbow", 5, 3], ["pipe-tee", 9, 1], ["pipe-elbow", 9, 3],
    ]);
  });

  test("the supply runs on past the banks and down, and the return comes back along the bottom", () => {
    const s = plant(TWO_BOILERS);
    const end = Math.max(...s.tiles.filter((t) => t.tile === "pipe-elbow").map((t) => t.col));
    assert.deepEqual(placed(s, "pipe-elbow").filter(([, col]) => col === end), [["pipe-elbow", end, 1],
      ["pipe-elbow", end, 5]]);
    assert.ok(s.tiles.filter((t) => t.row === 5 && t.tile === "pipe").every((t) => t.reverse));
    assert.equal(s.rows, 7);
  });

  test("marks the asset it is of, and names the rest above them as links to their pages", () => {
    const s = plant(TWO_BOILERS);
    assert.deepEqual(s.tiles.filter((t) => t.mark).map((t) => [t.tile, t.row]), [["boiler", 1]]);
    assert.deepEqual(s.tags.filter((t) => t.mark || t.assetId).map((t) => [t.label, t.mark ?? t.assetId]), [
      ["B-1", true], ["B-2", "a.2"], ["HWP-1", "a.3"], ["HWP-2", "a.4"],
    ]);
  });

  test("the plant's own schematic marks none of it, and names each as a link to its page", () => {
    const proj = testProj(BOILER, "mech.boiler", TWO_BOILERS, [], "B-1", { systems: [HOT(TWO_BOILERS)] });
    const s = systemLayout(proj, "sys.1")!;
    assert.equal(s.title, "Hot Water");
    assert.deepEqual(s.tiles.filter((t) => t.mark), []);
    assert.deepEqual(s.tags.filter((t) => t.mark || t.assetId).map((t) => [t.label, t.mark ?? t.assetId]), [
      ["B-1", "a.1"], ["B-2", "a.2"], ["HWP-1", "a.3"], ["HWP-2", "a.4"],
    ]);
  });

  test("a boiler shows its firing rate, a pump its speed, and each its run status and alarm", () => {
    const s = plant(TWO_BOILERS);
    assert.deepEqual(s.tags.filter((t) => t.row === 0 && t.col < 10).map((t) => [t.label, t.pointId]), [
      ["B-1", id(BOILER, "Firing Rate")], ["HWP-1", "s.3.2"],
    ]);
    assert.equal(s.tiles.find((t) => t.tile === "boiler")!.slots.main, id(BOILER, "Boiler Status"));
    assert.deepEqual(placed(s, "alarm"), [["alarm", 3, 1], ["alarm", 3, 3]]);
  });

  test("a pump's page shows the same loop, with the pump marked", () => {
    const others: Other[] = [
      { id: "a.2", name: "B-1", type: "mech.boiler", points: BOILER },
      { id: "a.5", name: "AHU-1", type: "mech.ahu", fedBy: ["a.1"] },
    ];
    const s = layout(HWP, "mech.pump", others, ["a.2"], "HWP-1", { systems: [HOT(others)] })!;
    assert.equal(s.title, "Hot Water");
    assert.deepEqual(placed(s, "boiler", "pump"), [["boiler", 1, 1], ["pump", 5, 1]]);
    assert.deepEqual(s.tiles.filter((t) => t.mark).map((t) => t.tile), ["pump"]);
  });

  test("its pipes flow while any of its pumps runs, each pump's branch only while it runs", () => {
    const s = plant(TWO_BOILERS);
    const pipes = s.tiles.filter((t) => t.tile.startsWith("pipe"));
    const flows = (col: number, row: number) => pipes.find((t) => t.col === col && t.row === row)!.runs?.join();
    assert.ok(pipes.every((t) => t.tone === "hot"));
    assert.deepEqual([flows(12, 1), flows(6, 1), flows(8, 1), flows(6, 3), flows(8, 3)],
      ["s.3.1,s.4.1", "s.3.1", "s.3.1", "s.4.1", "s.4.1"]);
  });

  test("a header's length flows for the branches it feeds, and each arm of a tee for its own", () => {
    const s = plant(TWO_BOILERS);
    assert.deepEqual([flows(s, 5, 1), flows(s, 5, 2), flows(s, 5, 3), flows(s, 9, 2), flows(s, 9, 1)], [
      { left: "s.3.1,s.4.1", right: "s.3.1", down: "s.4.1" },
      "s.4.1",
      "s.4.1",
      "s.4.1",
      { left: "s.3.1", right: "s.3.1,s.4.1", down: "s.4.1" },
    ]);
  });

  test("each arm of a tee runs the way its water goes, against how it is drawn where water comes in", () => {
    const against = (s: Schematic, col: number, row: number) =>
      s.tiles.find((t) => t.col === col && t.row === row && t.tile === "pipe-tee")!.against;
    const two = plant(TWO_BOILERS);
    assert.deepEqual([against(two, 5, 1), against(two, 9, 1), against(two, 0, 3)], [undefined, ["down"], undefined]);
    const three = plant([...TWO_BOILERS, { id: "a.8", name: "HWP-3", type: "mech.pump", fedBy: ["a.1", "a.2"],
      points: HWP }]);
    assert.deepEqual([against(three, 5, 3), against(three, 9, 3)], [["left", "right"], ["left", "right", "down"]]);
  });

  test("a boiler's branch flows while the loop does, as a boiler that is off may still pass water", () => {
    const s = plant(TWO_BOILERS);
    const all = "s.3.1,s.4.1";
    assert.deepEqual([flows(s, 0, 1), flows(s, 0, 3), flows(s, 4, 3)],
      [all, { left: all, right: all, down: all }, all]);
  });

  test("a sole boiler's temperatures are the supply's and return's, and a pump's pressure is the loop's", () => {
    const others: Other[] = [
      { id: "a.3", name: "HWP-1", type: "mech.pump", fedBy: ["a.1"], points: HWP },
      { id: "a.5", name: "AHU-1", type: "mech.ahu", fedBy: ["a.3"] },
    ];
    const s = plant(others);
    assert.deepEqual(s.tags.filter((t) => t.assetId === undefined && !t.mark).map((t) => [t.label, t.col, t.row]), [
      ["Supply", 8, 0], ["Differential Pressure", 11, 0], ["Return", 8, 4],
    ]);
    assert.deepEqual(placed(s, "probe"), [["probe", 8, 1], ["probe", 8, 3], ["probe", 11, 1]]);
  });

  test("a bank of one has no headers, so a sole boiler's pumps branch right after it", () => {
    const s = plant(ONE_BOILER);
    assert.deepEqual(line(s).filter(([, t]) => t !== "pipe"), [[0, "pipe-elbow"], [1, "boiler"], [4, "pipe-tee"],
      [6, "pump"], [8, "pipe-tee"], [10, "probe"], [13, "probe"], [15, "pipe-elbow"]]);
  });

  test("a length of pipe comes between each pump or probe and what is next to it, and its pipes leave no gap", () => {
    const pumps = TWO_BOILERS.filter((o) => o.type !== "mech.boiler");
    for (const others of [TWO_BOILERS, ONE_BOILER, TWO_BOILERS.filter((o) => o.id !== "a.4"),
      pumps.filter((o) => o.id !== "a.4"), []]) {
      const s = plant(others);
      const supply = s.tiles.filter((t) => t.row === 1 && !["alarm", "loads"].includes(t.tile));
      const end = Math.max(...supply.map((t) => t.col));
      const pipes = supply.filter((t) => t.tile === "pipe").map((t) => t.col);
      const probes = supply.filter((t) => t.tile === "probe").map((t) => t.col);
      for (const col of [...probes, ...supply.filter((t) => t.tile === "pump").map((t) => t.col)]) {
        for (const c of [col - 1, col + 1]) assert.ok(pipes.includes(c) && !probes.includes(c), `${col} of ${end}`);
      }
      const taken = supply.filter((t) => t.tile !== "probe")
        .flatMap((t) => t.tile === "boiler" ? [t.col, t.col + 1, t.col + 2] : [t.col]).sort((a, b) => a - b);
      assert.deepEqual(taken, Array.from({ length: end + 1 }, (_, i) => i));
    }
  });

  test("tags in a row of a plant are at least three cells apart", () => {
    for (const others of [TWO_BOILERS, ONE_BOILER, TWO_BOILERS.filter((o) => o.id !== "a.4"), []]) {
      const { tags } = plant(others);
      for (const a of tags) {
        for (const b of tags) {
          if (a !== b && a.row === b.row) assert.ok(Math.abs(a.col - b.col) >= 3, JSON.stringify([a, b]));
        }
      }
    }
  });

  test("with several boilers, each shows its own supply temperature only if it has no firing rate", () => {
    const points = BOILER.filter((p) => p.type !== "load_sensor");
    const s = plant(TWO_BOILERS.map((o) => o.id === "a.2" ? { ...o, points } : o), points);
    assert.equal(s.tags.find((t) => t.label === "B-1")!.pointId, id(points, "HW Supply Temp"));
    assert.ok(!s.tags.some((t) => t.label === "Supply"));
  });

  test("its boilers and pumps take the colour of its water", () => {
    const s = plant(TWO_BOILERS);
    assert.deepEqual([...new Set(s.tiles.filter((t) => ["boiler", "pump"].includes(t.tile)).map((t) => t.tone))],
      ["hot"]);
  });

  test("what the loop serves is one load on the way down, beside a tile naming it, which lists it all", () => {
    const s = plant(TWO_BOILERS);
    const loads = s.tiles.find((t) => t.tile === "loads")!;
    assert.deepEqual([loads.label, loads.row, loads.col + 4], ["Serves (3)", 3, s.cols]);
    assert.deepEqual(loads.assetIds, ["a.6", "a.7", "a.5"]);
    const load = s.tiles.find((t) => t.tile === "load")!;
    assert.deepEqual([load.col, load.row, load.tone, load.runs], [loads.col - 1, 3, "hot", ["s.3.1", "s.4.1"]]);
    const none = plant(TWO_BOILERS.slice(0, 2));
    assert.equal(none.tiles.some((t) => t.tile === "loads" || t.tile === "load"), false);
  });

  test("a name with no reading is a tag with no point", () => {
    const s = plant([{ id: "a.3", name: "HWP-1", type: "mech.pump", fedBy: ["a.1"] }]);
    assert.deepEqual(s.tags.find((t) => t.label === "HWP-1"), { col: 5, row: 0, label: "HWP-1", align: "bottom",
      assetId: "a.3" });
  });

  test("every plant it lays out draws with Astra's tiles", () => {
    const tiles = JSON.parse(readFileSync(new URL("../../schematics/tiles.json", import.meta.url), "utf8")) as TileSet;
    assert.doesNotThrow(() => drawSchematic(plant(TWO_BOILERS), tiles));
    assert.doesNotThrow(() => drawSchematic(plant([]), tiles));
    for (const id of ["sys.1", "sys.2", "sys.3"]) {
      assert.doesNotThrow(() => drawSchematic(systemLayout(TOWER, id)!, tiles));
    }
  });

  test("a boiler or pump in no system gets a board", () => {
    assert.ok(layout(HWP, "mech.pump")!.tiles.some((t) => t.tile === "device"));
  });

  test("a heat exchanger makes the water of the loop it heats, and is a load on the one heating it", () => {
    const hot = systemLayout(TOWER, "sys.1")!;
    assert.deepEqual([placed(hot, "boiler", "exchanger"), hot.tiles.find((t) => t.tile === "loads")!.assetIds],
      [[["boiler", 1, 1]], ["a.5", "a.6", "a.3", "a.4"]]);
    const loop = systemLayout(TOWER, "sys.2")!;
    assert.deepEqual(placed(loop, "cooler", "exchanger"), [["cooler", 1, 1], ["exchanger", 1, 3]]);
    assert.deepEqual(new BlockTileLayout().layout(TOWER, TOWER.asset("a.3")!).title, "HP Loop");
  });

  test("a system of only a water heater draws its tank and its temperatures", () => {
    const s = systemLayout(TOWER, "sys.3")!;
    assert.deepEqual(placed(s, "heater").length, 1);
    assert.deepEqual(s.tags.filter((t) => t.pointId).map((t) => [t.label, t.pointId]),
      [["Supply", "s.5.1"], ["Return", "s.5.2"]]);
  });

  test("with no pumps, it flows while a pump its boiler has a point for runs, but not a tower's spray pump", () => {
    const runs = (id: string) => new Set(systemLayout(TOWER, id)!.tiles.filter((t) => t.tile === "pipe")
      .map((t) => t.runs?.join()));
    assert.deepEqual([[...runs("sys.1")], [...runs("sys.2")]], [["s.1.1"], ["s.3.1"]]);
  });

  test("a system with nothing to draw has no schematic", () => {
    for (const id of ["sys.4", "sys.5", "sys.6"]) assert.equal(systemLayout(TOWER, id), undefined);
  });
});
