// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "../model.ts";
import type { Proj } from "../proj.ts";
import { byName, type Loop, LOOP_NAMES, LOOP_TONES, loopOf, makersOf, makesWater } from "./feeds.ts";
import { isAlarm, pickPoint } from "./pick-point.ts";
import type { PlacedTag, PlacedTile, Schematic } from "./schematic.ts";

//////////////////////////////////////////////////////////////////////////
// plantLayout
//////////////////////////////////////////////////////////////////////////

/**
 * Return the schematic of the plant `asset` is in, such as a
 * boiler, chiller, or pump, with `asset` marked. Its own points
 * are read from `proj` with the rest of the plant's.
 *
 * A plant is one loop of water: what makes the water, a bank of
 * boilers, say, then a bank of pumps, along the supply, which
 * goes on to what the loop serves and comes back as the return.
 * Each bank is its assets side by side between two headers, each
 * named above it, a link to its page, with its load or speed.
 * The return comes up into the first bank's inlet header.
 *
 * The supply has its temperature and differential pressure on
 * it, tagged above, and the return its temperature, tagged
 * below. What the loop serves is one tile, past the end of the
 * supply. Its pipes flow while any of its pumps runs, or with no
 * pumps, while any of what makes its water runs.
 */
export function plantLayout(proj: Proj, asset: Asset, _points: readonly Point[]): Schematic {
  const plant = plantOf(proj, asset);
  const banks = [plant.makers, plant.pumps].filter((b) => b.length > 0);
  const deep = Math.max(...banks.map((b) => b.length));
  const branch = (i: number) => 1 + 2 * i;
  const ret = branch(deep - 1) + 2;
  const loop = plant.loop;
  const water = loop === undefined ? undefined : LOOP_TONES[loop];
  const pointsOf = (a: Asset) => a.sourceIds.flatMap((id) => proj.points(id));
  const all = [...plant.makers, ...plant.pumps].flatMap(pointsOf);
  const runOf = (a: Asset) => pickPoint(pointsOf(a), a.type === "mech.pump" ? PUMP_RUN : MAKER_RUN);
  const runs = (plant.pumps.length > 0 ? plant.pumps : plant.makers).flatMap((a) => runOf(a)?.id ?? []);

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

  // Each bank: its inlet header, then each asset on its own
  // branch, then its outlet header. The first bank's inlet
  // header comes up from the return; a later one's comes down
  // from the supply. In a bank of several pumps, water flows
  // through a pump's branch only while it runs, and through a
  // length of header only for the branches it feeds. A boiler
  // or chiller that is off may still pass water, so the rest
  // flow while the loop does.
  banks.forEach((bank, b) => {
    const x = b * BANK_COLS;
    const last = branch(bank.length - 1);
    const own = bank.map((a) => {
      const run = runOf(a);
      return bank.length > 1 && a.type === "mech.pump" && run !== undefined ? [run.id] : runs;
    });
    const feeding = (row: number, up: boolean) =>
      [...new Set(own.filter((_, i) => up ? branch(i) <= row : branch(i) >= row).flat())];
    for (let row = 1; row <= (b === 0 ? ret : last); row++) {
      const i = (row - 1) / 2;
      const on = Number.isInteger(i) && i < bank.length;
      if (b === 0) {
        const flows = feeding(row, true);
        if (row === ret) pipe("pipe-elbow", x, row, 180);
        else if (row === 1) pipe("pipe-elbow", x, row, 270, false, flows);
        else pipe(on ? "pipe-tee" : "pipe", x, row, 270, false, flows);
      } else if (row === 1) {
        pipe(bank.length > 1 ? "pipe-tee" : "pipe", x, row);
      } else if (row === last) {
        pipe("pipe-elbow", x, row, 180, true, feeding(row, false));
      } else {
        pipe(on ? "pipe-tee" : "pipe", x, row, on ? 270 : 90, false, feeding(row, false));
      }
    }
    for (let row = 1; row <= last; row++) {
      const i = (row - 1) / 2;
      const on = Number.isInteger(i) && i < bank.length;
      const flows = feeding(row, false);
      if (row === 1) pipe(bank.length > 1 ? "pipe-tee" : "pipe", x + 4, row);
      else if (row === last) pipe("pipe-elbow", x + 4, row, 90, true, flows);
      else if (on) pipe("pipe-tee", x + 4, row, 90, true, flows);
      else pipe("pipe", x + 4, row, 270, false, flows);
    }

    // A pump sits on its branch between two lengths of pipe; a
    // boiler, chiller, or cooler spans its branch.
    bank.forEach((a, i) => {
      const row = branch(i);
      const points = pointsOf(a);
      const pump = a.type === "mech.pump";
      const run = runOf(a);
      const shown = pump ? pickPoint(points, PUMP_SPEED)
        : pickPoint(points, LOAD) ?? (plant.makers.length > 1 && loop !== undefined
          ? pickPoint(points, temps(loop).leaving) : undefined);
      const tile = TILES[a.type] ?? "pump";
      const wide = tile !== "pump";
      if (!wide) pipe("pipe", x + 1, row, 0, false, own[i]);
      tiles.push({
        tile, col: wide ? x + 1 : x + 2, row, turn: 0, tone: pump ? "run" : water ?? "run",
        ...a.id === asset.id ? { mark: true } : {}, slots: run === undefined ? {} : { main: run.id },
      });
      if (!wide) pipe("pipe", x + 3, row, 0, false, own[i]);
      const alarm = points.find(isAlarm);
      if (alarm !== undefined) {
        tiles.push({ tile: "alarm", col: wide ? x + 3 : x + 2, row, turn: 0, slots: { main: alarm.id } });
      }
      above.push({
        col: x + 2, row: row - 1, label: a.name, align: "bottom",
        ...shown === undefined ? {} : { pointId: shown.id },
        ...a.id === asset.id ? { mark: true } : { assetId: a.id },
      });
    });
  });

  // The supply, on to its end past its probes, then down; the
  // return, back along the bottom to the first bank.
  const start = banks.length * BANK_COLS;
  const t = loop === undefined ? undefined : temps(loop);
  const one = plant.makers.length === 1 ? plant.makers.flatMap(pointsOf) : [];
  const supplyTemp = t === undefined ? undefined : pickPoint(all, t.supply) ?? pickPoint(one, t.leaving);
  const returnTemp = t === undefined ? undefined : pickPoint(all, t.ret) ?? pickPoint(one, t.entering);
  const dp = t === undefined ? undefined : pickPoint(all, t.dp);
  let col = start + 1;
  const probe = (point: Point | undefined, label: string, row: number) => {
    if (point === undefined) return;
    tiles.push({ tile: "probe", col, row, turn: row === 1 ? 180 : 0, slots: { main: point.id } });
    (row === 1 ? above : below).push({ col, row: row === 1 ? 0 : row + 1, pointId: point.id, label,
      align: row === 1 ? "bottom" : "top" });
  };
  probe(supplyTemp, "Supply", 1);
  probe(returnTemp, "Return", ret);
  if (supplyTemp !== undefined || returnTemp !== undefined) col += PROBE_GAP;
  probe(dp, "Differential pressure", 1);
  if (dp !== undefined) col += PROBE_GAP;
  const end = Math.max(col, start + 2);
  for (let c = start; c < end; c++) pipe("pipe", c, 1);
  pipe("pipe-elbow", end, 1);
  for (let row = 2; row < ret; row++) pipe("pipe", end, row, 90);
  pipe("pipe-elbow", end, ret, 90);
  for (let c = 1; c < end; c++) pipe("pipe", c, ret, 0, true);

  // What the loop serves, beside the end, half way down.
  let cols = end + 1;
  if (plant.loads.length > 0) {
    tiles.push({ tile: "loads", col: cols, row: deep + 1, turn: 0, label: sayLoads(plant.loads), slots: {} });
    cols += LOADS_COLS;
  }

  return {
    title: loop === undefined || loop === "air" ? "Water loop" : `${LOOP_NAMES[loop]} loop`,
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
 * Return the plant `asset` is in: what makes its water and the
 * pumps it feeds, each by name, and what those pumps feed.
 *
 * It starts from `asset`, or what makes its water if it is a
 * pump, then takes in each pump that draws from what is in, and
 * what makes the water of each pump that is in, until no more
 * join. What the loop serves is what its pumps feed, or what
 * its boilers or chillers feed directly.
 */
function plantOf(proj: Proj, asset: Asset): Plant {
  const makers = new Map<string, Asset>();
  const pumps = new Map<string, Asset>();
  if (makesWater(asset)) makers.set(asset.id, asset);
  else pumps.set(asset.id, asset);
  for (const m of makersOf(proj, asset)) makers.set(m.id, m);

  const assets = proj.assets().toArray();
  for (let grew = true; grew;) {
    grew = false;
    for (const a of assets) {
      if (a.type === "mech.pump" && !pumps.has(a.id) && a.fedByAssetIds.some((id) => makers.has(id))) {
        pumps.set(a.id, a);
        grew = true;
      }
    }
    for (const p of pumps.values()) {
      for (const m of makersOf(proj, p)) {
        if (makers.has(m.id)) continue;
        makers.set(m.id, m);
        grew = true;
      }
    }
  }

  const from = pumps.size > 0 ? pumps : makers;
  const loads = assets.filter((a) => !makers.has(a.id) && !pumps.has(a.id)
    && a.fedByAssetIds.some((id) => from.has(id)));
  const loop = loopOf(proj, asset) ?? [...makers.values()].map((m) => loopOf(proj, m)).find((l) => l !== undefined);
  return {
    ...loop === undefined ? {} : { loop },
    makers: [...makers.values()].sort(byName),
    pumps: [...pumps.values()].sort(byName),
    loads: loads.sort(byName),
  };
}

/**
 * Return what a loop serves, said briefly: "AHU-1", "AHU-1 and
 * AHU-2", or "AHU-1 and 10 more".
 */
function sayLoads(loads: readonly Asset[]): string {
  if (loads.length <= 2) return loads.map((a) => a.name).join(" and ");
  return `${loads[0].name} and ${loads.length - 1} more`;
}

/** Return the point types of loop `loop`'s temperatures. */
function temps(loop: Loop): Temps {
  const w = `${loop}_water`;
  return {
    supply: [`supply_${w}_temp_sensor`],
    ret: [`return_${w}_temp_sensor`],
    leaving: [`leaving_${w}_temp_sensor`],
    entering: [`entering_${w}_temp_sensor`],
    dp: [`${w}_diff_pressure_sensor`],
  };
}

//////////////////////////////////////////////////////////////////////////
// Types
//////////////////////////////////////////////////////////////////////////

/** One loop of water and the assets on it. */
interface Plant {
  /** What it carries, if known. */
  loop?: Loop;

  /** What makes its water, by name. */
  makers: Asset[];

  /** Its pumps, by name. */
  pumps: Asset[];

  /** What it serves, by name. */
  loads: Asset[];
}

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
 * Columns of a bank: its inlet header, a pipe, its assets, a
 * pipe, and its outlet header.
 */
const BANK_COLS = 5;

/** Columns between probes on the supply, so tags have room. */
const PROBE_GAP = 4;

/** Width of the `loads` tile, in cells. */
const LOADS_COLS = 4;

/** Tile of each type of asset in a plant, by Novant type. */
const TILES: Readonly<Record<string, string>> = {
  "mech.boiler": "boiler",
  "mech.chiller": "chiller",
  "mech.dry_cooler": "cooler",
  "mech.ct": "cooler",
  "mech.pump": "pump",
};

/** Point types of a boiler or chiller running, in order. */
const MAKER_RUN = ["run_sensor", "run_cmd", "enable_sensor", "enable_cmd"];

/** Point types of a pump running, in order. */
const PUMP_RUN = ["pump_run_sensor", "run_sensor", "pump_run_cmd", "run_cmd", "enable_sensor", "enable_cmd",
  "pump_speed_sensor", "pump_speed_cmd"];

/** Point types of a pump's speed. */
const PUMP_SPEED = ["pump_speed_sensor", "pump_speed_cmd"];

/** Point types of a boiler's firing rate or a chiller's load. */
const LOAD = ["load_sensor"];
