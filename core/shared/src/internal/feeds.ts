// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "../model.ts";
import type { Proj } from "../proj.ts";
import { pickPoint } from "./pick-point.ts";
import type { PlacedLink, SchematicTone } from "./schematic.ts";

//////////////////////////////////////////////////////////////////////////
// feederLinks
//////////////////////////////////////////////////////////////////////////

/**
 * Return links to what feeds `asset`, each placed where it
 * joins the drawing, at the cells in `at`: what feeds it air at
 * its inlet, but never return air, whose `air_stream` is
 * "return", as a return main's is; and each loop of water it
 * takes under the coil the water serves. Hot water serves the
 * heating coil, and chilled or condenser water the cooling
 * coil. What has nowhere to join gets no link, and a page lists
 * it apart.
 *
 * A loop gets one link, named for its water, however many pumps
 * feed it, as which pump runs is the plant's concern, not the
 * coil's. It goes to what makes the water, such as the boiler
 * the pumps draw from, the first by name if several do, so a
 * page can link to the plant it is in. It takes the tone of its
 * water, and the points that say whether each of its feeders
 * runs, such as their pumps' status, so a page can show the
 * water flowing while any one does.
 *
 * The links under one coil are `LINK_GAP` cells apart, centred
 * under it, but never nearer than that to the links under the
 * coil before it.
 */
export function feederLinks(proj: Proj, asset: Asset, at: FeederCells): PlacedLink[] {
  const feeders = asset.fedByAssetIds.flatMap((id) => proj.asset(id) ?? []);
  const links: PlacedLink[] = [];

  const air = feeders.find((a) => loopOf(proj, a) === "air" && a.props.air_stream !== "return");
  if (air !== undefined && at.inlet !== undefined) {
    links.push({ assetId: air.id, label: air.name, feeds: "air", ...at.inlet, labelCol: at.inlet.col,
      pointIds: [] });
  }

  const coils = [
    { cell: at.heat, loops: ["hot"] as const },
    { cell: at.cool, loops: ["chilled", "condenser"] as const },
  ].flatMap(({ cell, loops }) => {
    const found = loops.flatMap((loop) => {
      const on = feeders.filter((a) => loopOf(proj, a) === loop);
      return on.length === 0 ? [] : [{ loop, feeders: on }];
    });
    return cell === undefined || found.length === 0 ? [] : [{ cell, found }];
  }).sort((a, b) => a.cell.col - b.cell.col);
  let next = -Infinity;
  for (const { cell, found } of coils) {
    const start = Math.max(cell.col - (found.length - 1) * LINK_GAP / 2, next);
    found.forEach(({ loop, feeders }, i) => {
      const maker = feeders.flatMap((a) => makersOf(proj, a)).sort(byName)[0];
      const runs = feeders.flatMap((a) => pickPoint(a.sourceIds.flatMap((id) => proj.points(id)), RUN) ?? []);
      links.push({
        ...maker === undefined ? {} : { assetId: maker.id },
        label: LOOP_NAMES[loop], feeds: "water", ...cell, labelCol: start + i * LINK_GAP,
        tone: LOOP_TONES[loop], pointIds: runs.map((p) => p.id),
      });
    });
    next = start + found.length * LINK_GAP;
  }
  return links;
}

/**
 * Return what makes the water asset `a` carries: `a` itself if
 * it is a boiler, chiller, or the like, or else what makes the
 * water of what feeds it, as for a pump.
 */
export function makersOf(proj: Proj, a: Asset, seen: ReadonlySet<string> = new Set()): Asset[] {
  if (makesWater(a)) return [a];
  if (seen.has(a.id)) return [];
  return a.fedByAssetIds.flatMap((id) => {
    const feeder = proj.asset(id);
    return feeder === undefined ? [] : makersOf(proj, feeder, new Set([...seen, a.id]));
  });
}

/**
 * Return true if asset `a` makes the water it feeds, as a
 * boiler, chiller, dry cooler, or cooling tower does.
 */
export function makesWater(a: Asset): boolean {
  return WATER_TYPES[a.type] !== undefined;
}

/** Return -1, 0, or 1 as asset `a`'s name sorts before `b`'s. */
export function byName(a: Asset, b: Asset): number {
  return a.name.localeCompare(b.name, undefined, { numeric: true });
}

/**
 * Return what asset `a` carries to what it feeds: air, or hot,
 * chilled, or condenser water; undefined if it isn't known. A
 * pump carries what its `fluid_loop` says, or else what the
 * asset that feeds it does, such as hot water from a boiler.
 */
export function loopOf(proj: Proj, a: Asset, seen: ReadonlySet<string> = new Set()): Loop | undefined {
  if (AIR_TYPES.includes(a.type)) return "air";
  const own = WATER_TYPES[a.type];
  if (own !== undefined) return own;
  if (a.type !== "mech.pump" || seen.has(a.id)) return undefined;
  const fluid = a.props.fluid_loop ?? "";
  const named = FLUIDS.find(([re]) => re.test(fluid))?.[1];
  if (named !== undefined) return named;
  for (const id of a.fedByAssetIds) {
    const feeder = proj.asset(id);
    const loop = feeder === undefined ? undefined : loopOf(proj, feeder, new Set([...seen, a.id]));
    if (loop !== undefined && loop !== "air") return loop;
  }
  return undefined;
}

//////////////////////////////////////////////////////////////////////////
// Types
//////////////////////////////////////////////////////////////////////////

/** Where the assets that feed one can join its drawing. */
export interface FeederCells {
  /** Cell of its inlet, for what feeds it air. */
  inlet?: Cell;

  /** Cell of its heating coil, for what feeds it hot water. */
  heat?: Cell;

  /**
   * Cell of its cooling coil, for what feeds it chilled or
   * condenser water.
   */
  cool?: Cell;
}

/** A cell on the grid. */
interface Cell {
  /** Its column. */
  col: number;

  /** Its row. */
  row: number;
}

/** What an asset carries to what it feeds. */
export type Loop = "air" | "hot" | "chilled" | "condenser";

//////////////////////////////////////////////////////////////////////////
// Rules
//////////////////////////////////////////////////////////////////////////

/** Cells between the names of the links under one coil. */
const LINK_GAP = 2;

/** Asset types that feed what they feed air. */
const AIR_TYPES = [
  "mech.ahu", "mech.rtu", "mech.doas", "mech.mau", "mech.erv", "mech.hrv", "mech.heat_wheel", "mech.hp",
  "mech.fan",
];

/** Asset types that make the water they feed, by its loop. */
const WATER_TYPES: Readonly<Record<string, Loop>> = {
  "mech.boiler": "hot",
  "mech.chiller": "chilled",
  "mech.ct": "condenser",
  "mech.dry_cooler": "condenser",
};

/** Name of the water of each loop of water. */
export const LOOP_NAMES: Readonly<Record<Exclude<Loop, "air">, string>> = {
  hot: "Hot Water",
  chilled: "Chilled Water",
  condenser: "Condenser Water",
};

/** Tone of the water of each loop. */
export const LOOP_TONES: Readonly<Record<Loop, SchematicTone>> = {
  air: "supply",
  hot: "hot",
  chilled: "chilled",
  condenser: "condenser",
};

/**
 * Point types that say whether an asset runs, in order: its run
 * status, its run command, whether it is enabled, then a pump's
 * speed, which is above zero while it runs.
 */
const RUN = [
  "pump_run_sensor", "run_sensor", "pump_run_cmd", "run_cmd", "enable_sensor", "enable_cmd",
  "pump_speed_sensor", "pump_speed_cmd",
];

/** Patterns of a pump's `fluid_loop`, and the loop each is. */
const FLUIDS: readonly [RegExp, Loop][] = [
  [/hot|heat/, "hot"],
  [/chill/, "chilled"],
  [/condens/, "condenser"],
];
