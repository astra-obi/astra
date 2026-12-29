// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point, System } from "../model.ts";
import type { Proj } from "../proj.ts";
import { flowPoints, loopTone, runPoint } from "./feeds.ts";
import { isAlarm, pickPoint } from "./pick-point.ts";
import type { PlacedTag, PlacedTile, Schematic } from "./schematic.ts";
import { carriedBy, pointsOf, systemParts } from "./system-parts.ts";

//////////////////////////////////////////////////////////////////////////
// plantLayout
//////////////////////////////////////////////////////////////////////////

/**
 * Return the schematic of the plant `asset` makes or pumps the
 * water of, such as a boiler, chiller, or pump, with `asset`
 * marked; undefined if it is in none. Its own points are read
 * from `proj` with the rest of the plant's.
 *
 * A plant is a system of water: what makes the water, a bank of
 * boilers, say, then a bank of pumps, along the supply, which
 * goes on to what the loop serves and comes back as the return.
 * Each bank is its assets side by side between two headers, each
 * named above it, a link to its page, with its load or speed. A
 * bank of one needs no headers, so it sits right on the supply.
 * The return comes up into the first bank's inlet.
 *
 * The supply has its temperature and differential pressure on
 * it, tagged above, and the return its temperature, tagged
 * below. What the loop serves is one load on its way down from
 * the supply to the return, beside a tile naming it, from which
 * a page can list it all. Its pipes flow while any of its pumps
 * runs, or with no pumps, while any of what makes its water
 * runs.
 *
 * It is as short as it can be, so it is drawn as large as it can
 * be: one length of pipe comes between a pump or a probe and
 * what is next to it, and more only where tags need the room.
 */
export function plantLayout(proj: Proj, asset: Asset, _points: readonly Point[]): Schematic | undefined {
  const plant = carriedBy(proj, asset).find((s) => {
    const { makers, pumps } = systemParts(proj, s);
    return makers.includes(asset) || pumps.includes(asset);
  });
  return plant === undefined ? undefined : drawPlant(proj, plant, asset);
}

/**
 * Return the schematic of `system`, a system of water, as
 * `plantLayout` lays it out, with `marked` marked, or with none
 * marked and every asset drawn a link, as for the system's own
 * page; undefined if nothing in it makes or pumps its water.
 */
export function drawPlant(proj: Proj, system: System, marked?: Asset): Schematic | undefined {
  const plant = systemParts(proj, system);
  if (plant.makers.length + plant.pumps.length === 0) return undefined;
  const banks = [plant.makers, plant.pumps].filter((b) => b.length > 0);
  const deep = Math.max(...banks.map((b) => b.length));
  const branch = (i: number) => 1 + 2 * i;
  const ret = branch(deep - 1) + 2;
  const loop = system.props.fluid_loop;
  const water = loopTone(system);
  const all = [...plant.makers, ...plant.pumps].flatMap((a) => pointsOf(proj, a));
  const runOf = (a: Asset) => runPoint(a, pointsOf(proj, a));
  const runs = flowPoints(proj, plant);

  const tiles: PlacedTile[] = [];
  const above: PlacedTag[] = [];
  const below: PlacedTag[] = [];

  // A length of pipe, or a fitting, at `col`, `row`, flowing
  // while any of `flows` is on.
  const pipe = (tile: string, col: number, row: number, turn: PlacedTile["turn"] = 0, reverse = false,
    flows = runs) => {
    tiles.push({
      tile, col, row, turn, ...water === undefined ? {} : { tone: water }, ...reverse ? { reverse } : {},
      runs: flows, slots: {},
    });
  };

  // A tee at `col`, `row`, each of its arms flowing while any of
  // its own points is on: those of `arms`, by which way the arm
  // goes once turned, so an arm to a pump that is off stays dry.
  // Water comes in by the arms on sides `ins`, and goes out by
  // the rest. As drawn, it comes in by the left arm only, so any
  // other arm runs against the way it is drawn.
  const tee = (col: number, row: number, turn: PlacedTile["turn"], arms: Arms, ins: readonly Side[]) => {
    const sides = ARM_SIDES[turn];
    const against = ARMS.filter((_, i) => (i === 0) !== ins.includes(sides[i]));
    tiles.push({
      tile: "pipe-tee", col, row, turn, ...water === undefined ? {} : { tone: water },
      flows: Object.fromEntries(ARMS.map((arm, i) => [arm, arms[sides[i]] ?? []])),
      ...against.length === 0 ? {} : { against }, slots: {},
    });
  };

  // Each bank: its inlet header, then each asset on its own
  // branch, then its outlet header. The first bank's inlet
  // header comes up from the return; a later one's comes down
  // from the supply. In a bank of several pumps, water flows
  // through a pump's branch only while it runs, and through a
  // length of header only for the branches it feeds. A boiler
  // or chiller that is off may still pass water, so the rest
  // flow while the loop does. A bank of one has no headers, but
  // the first bank always has its inlet, for the return. `start`
  // is the first column past the banks so far.
  let start = 0;
  banks.forEach((bank, b) => {
    const several = bank.length > 1;
    const inlet = start;
    const body = b === 0 || several ? inlet + 1 : inlet;
    const outlet = body + BODY_COLS;
    start = several ? outlet + 1 : outlet;
    const last = branch(bank.length - 1);
    const own = bank.map((a) => {
      const run = runOf(a);
      return several && a.type === "mech.pump" && run !== undefined ? [run.id] : runs;
    });
    const feeding = (row: number, up: boolean) =>
      [...new Set(own.filter((_, i) => up ? branch(i) <= row : branch(i) >= row).flat())];
    for (let row = 1; body > inlet && row <= (b === 0 ? ret : last); row++) {
      const i = (row - 1) / 2;
      const on = Number.isInteger(i) && i < bank.length;
      if (b === 0) {
        const flows = feeding(row, true);
        if (row === ret) pipe("pipe-elbow", inlet, row, 180);
        else if (row === 1) pipe("pipe-elbow", inlet, row, 270, false, flows);
        else if (on) tee(inlet, row, 270, { s: flows, n: feeding(row - 1, true), e: own[i] }, ["s"]);
        else pipe("pipe", inlet, row, 270, false, flows);
      } else if (row === 1) {
        tee(inlet, row, 0, { w: feeding(1, false), e: own[0], s: feeding(2, false) }, ["w"]);
      } else if (row === last) {
        pipe("pipe-elbow", inlet, row, 180, true, feeding(row, false));
      } else if (on) {
        tee(inlet, row, 270, { n: feeding(row, false), s: feeding(row + 1, false), e: own[i] }, ["n"]);
      } else {
        pipe("pipe", inlet, row, 90, false, feeding(row, false));
      }
    }
    for (let row = 1; several && row <= last; row++) {
      const i = (row - 1) / 2;
      const on = Number.isInteger(i) && i < bank.length;
      const flows = feeding(row, false);
      if (row === 1) tee(outlet, row, 0, { w: own[0], e: flows, s: feeding(2, false) }, ["w", "s"]);
      else if (row === last) pipe("pipe-elbow", outlet, row, 90, true, flows);
      else if (on) tee(outlet, row, 90, { n: flows, s: feeding(row + 1, false), w: own[i] }, ["s", "w"]);
      else pipe("pipe", outlet, row, 270, false, flows);
    }

    // A pump sits on its branch between two lengths of pipe; a
    // boiler, chiller, or cooler spans its branch.
    bank.forEach((a, i) => {
      const row = branch(i);
      const points = pointsOf(proj, a);
      const pump = a.type === "mech.pump";
      const run = runOf(a);
      const shown = pump ? pickPoint(points, PUMP_SPEED)
        : pickPoint(points, LOAD) ?? (plant.makers.length > 1 && loop !== undefined
          ? pickPoint(points, temps(loop).leaving) : undefined);
      const tile = TILES[a.type] ?? "pump";
      const wide = tile !== "pump";
      if (!wide) pipe("pipe", body, row, 0, false, own[i]);
      tiles.push({
        tile, col: wide ? body : body + 1, row, turn: 0, tone: water ?? "run",
        ...a.id === marked?.id ? { mark: true } : {}, slots: run === undefined ? {} : { main: run.id },
      });
      if (!wide) pipe("pipe", body + 2, row, 0, false, own[i]);
      const alarm = points.find(isAlarm);
      if (alarm !== undefined) {
        tiles.push({ tile: "alarm", col: wide ? body + 2 : body + 1, row, turn: 0, slots: { main: alarm.id } });
      }
      above.push({
        col: body + 1, row: row - 1, label: a.name, align: "bottom",
        ...shown === undefined ? {} : { pointId: shown.id },
        ...a.id === marked?.id ? { mark: true } : { assetId: a.id },
      });
    });
  });

  // The supply, on to its end just past its probes, then down
  // through what it serves, as one load half way; the return,
  // back along the bottom to the first bank.
  const t = loop === undefined ? undefined : temps(loop);
  const one = plant.makers.length === 1 ? plant.makers.flatMap((a) => pointsOf(proj, a)) : [];
  const supplyTemp = t === undefined ? undefined : pickPoint(all, t.supply) ?? pickPoint(one, t.leaving);
  const returnTemp = t === undefined ? undefined : pickPoint(all, t.ret) ?? pickPoint(one, t.entering);
  const dp = t === undefined ? undefined : pickPoint(all, t.dp);
  let col = start + 1;
  let end = col;
  const probe = (point: Point | undefined, label: string, row: number) => {
    if (point === undefined) return;
    tiles.push({ tile: "probe", col, row, turn: row === 1 ? 180 : 0, slots: { main: point.id } });
    (row === 1 ? above : below).push({ col, row: row === 1 ? 0 : row + 1, pointId: point.id, label,
      align: row === 1 ? "bottom" : "top" });
    end = col + 2;
  };
  probe(supplyTemp, "Supply", 1);
  probe(returnTemp, "Return", ret);
  if (supplyTemp !== undefined || returnTemp !== undefined) col += PROBE_GAP;
  probe(dp, "Differential Pressure", 1);
  for (let c = start; c < end; c++) pipe("pipe", c, 1);
  pipe("pipe-elbow", end, 1);
  for (let row = 2; row < ret; row++) {
    if (row === deep + 1 && plant.serves.length > 0) {
      tiles.push({ tile: "load", col: end, row, turn: 0, tone: water ?? "run", runs, slots: {} });
    } else {
      pipe("pipe", end, row, 90);
    }
  }
  pipe("pipe-elbow", end, ret, 90);
  for (let c = 1; c < end; c++) pipe("pipe", c, ret, 0, true);

  // What the loop serves, beside the end, half way down.
  let cols = end + 1;
  if (plant.serves.length > 0) {
    tiles.push(loadsTile(plant.serves, cols, deep + 1));
    cols += LOADS_COLS;
  }

  return {
    title: system.name,
    cols,
    rows: ret + 2,
    tiles,
    tags: [...above, ...below],
    links: [],
  };
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return a tile at `col`, `row` saying briefly how many things a
 * loop serves, or anything else does, "Serves (11)", from which
 * a page can list `loads`. It is `LOADS_COLS` wide.
 */
export function loadsTile(loads: readonly Asset[], col: number, row: number): PlacedTile {
  return { tile: "loads", col, row, turn: 0, label: `Serves (${loads.length})`, assetIds: loads.map((a) => a.id),
    slots: {} };
}

/**
 * Return the point types of the temperatures of a loop whose
 * `fluid_loop` is `loop`, such as "hot_water".
 */
function temps(loop: string): Temps {
  return {
    supply: [`supply_${loop}_temp_sensor`, `${loop}_supply_temp_sensor`],
    ret: [`return_${loop}_temp_sensor`, `${loop}_return_temp_sensor`],
    leaving: [`leaving_${loop}_temp_sensor`, "leaving_water_temp_sensor"],
    entering: [`entering_${loop}_temp_sensor`, "entering_water_temp_sensor"],
    dp: [`${loop}_diff_pressure_sensor`],
  };
}

//////////////////////////////////////////////////////////////////////////
// Types
//////////////////////////////////////////////////////////////////////////

/** A way an arm of a tee goes: north, east, south, or west. */
type Side = "n" | "e" | "s" | "w";

/**
 * Ids of the points that make each arm of a tee flow, by the
 * way it goes. A tee has three arms, so one way has none.
 */
type Arms = Partial<Record<Side, string[]>>;

/** Point types of a loop's temperatures and pressure. */
interface Temps {
  /** Its supply temperature, for the whole loop. */
  supply: string[];

  /** Its return temperature, for the whole loop. */
  ret: string[];

  /** Water leaving one boiler or chiller. */
  leaving: string[];

  /** Water entering one boiler or chiller. */
  entering: string[];

  /** Its differential pressure. */
  dp: string[];
}

//////////////////////////////////////////////////////////////////////////
// Rules
//////////////////////////////////////////////////////////////////////////

/**
 * Columns of a bank between its headers: a boiler or the like,
 * or a pump with a length of pipe on each side.
 */
const BODY_COLS = 3;

/**
 * Columns from one probe on the supply to the next: as near as
 * "Supply" and "Differential Pressure" fit side by side at the
 * smallest a schematic is drawn.
 */
const PROBE_GAP = 3;

/** Width of the `loads` tile, in cells. */
export const LOADS_COLS = 4;

/** The arms of a tee, as drawn, each the slot of its flow. */
const ARMS = ["left", "right", "down"] as const;

/**
 * The way each arm of a tee goes, once turned by each turn:
 * its left, right, then down arm, each "n", "e", "s", or "w".
 */
const ARM_SIDES: Readonly<Record<PlacedTile["turn"], readonly [Side, Side, Side]>> = {
  0: ["w", "e", "s"],
  90: ["n", "s", "w"],
  180: ["e", "w", "n"],
  270: ["s", "n", "e"],
};

/** Tile of each type of asset in a plant, by Novant type. */
const TILES: Readonly<Record<string, string>> = {
  "mech.boiler": "boiler",
  "mech.chiller": "chiller",
  "mech.dry_cooler": "cooler",
  "mech.ct": "cooler",
  "mech.hx": "exchanger",
  "mech.water_heater": "heater",
  "mech.pump": "pump",
};

/** Point types of a pump's speed. */
const PUMP_SPEED = ["pump_speed_sensor", "pump_speed_cmd"];

/** Point types of a boiler's firing rate or a chiller's load. */
const LOAD = ["load_sensor"];
