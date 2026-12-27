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
 * Return links to the assets that feed `asset`, each placed
 * where it joins the drawing, at the cells in `at`: what feeds
 * it air at its inlet, and what feeds it water under the coil
 * the water serves. Hot water serves the heating coil, and
 * chilled or condenser water the cooling coil. An asset with
 * nowhere to join gets no link, and a page lists it apart.
 *
 * The links under one coil are `LINK_GAP` cells apart, centred
 * under it, but never nearer than that to the links under the
 * coil before it. Each water link takes the tone of its water,
 * and the point that says whether its asset runs, such as a
 * pump's status, if it has one.
 */
export function feederLinks(proj: Proj, asset: Asset, at: FeederCells): PlacedLink[] {
  const feeders = asset.fedByAssetIds.flatMap((id) => proj.asset(id) ?? []);
  const links: PlacedLink[] = [];

  const air = feeders.find((a) => loopOf(proj, a) === "air");
  if (air !== undefined && at.inlet !== undefined) {
    links.push({ assetId: air.id, label: air.name, feeds: "air", ...at.inlet, labelCol: at.inlet.col });
  }

  const coils = [
    { cell: at.heat, feeders: feeders.filter((a) => loopOf(proj, a) === "hot") },
    { cell: at.cool, feeders: feeders.filter((a) => ["chilled", "condenser"].includes(loopOf(proj, a) ?? "")) },
  ].flatMap(({ cell, feeders }) => cell === undefined || feeders.length === 0 ? [] : [{ cell, feeders }])
    .sort((a, b) => a.cell.col - b.cell.col);
  let next = -Infinity;
  for (const { cell, feeders } of coils) {
    const start = Math.max(cell.col - (feeders.length - 1) * LINK_GAP / 2, next);
    feeders.forEach((a, i) => {
      const loop = loopOf(proj, a)!;
      const run = pickPoint(a.sourceIds.flatMap((id) => proj.points(id)), RUN);
      links.push({
        assetId: a.id, label: a.name, feeds: "water", ...cell, labelCol: start + i * LINK_GAP,
        tone: LOOP_TONES[loop], ...run === undefined ? {} : { pointId: run.id },
      });
    });
    next = start + feeders.length * LINK_GAP;
  }
  return links;
}

/**
 * Return what asset `a` carries to what it feeds: air, or hot,
 * chilled, or condenser water; undefined if it isn't known. A
 * pump carries what its `fluid_loop` says, or else what the
 * asset that feeds it does, such as hot water from a boiler.
 */
function loopOf(proj: Proj, a: Asset, seen: ReadonlySet<string> = new Set()): Loop | undefined {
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
type Loop = "air" | "hot" | "chilled" | "condenser";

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
  "mech.cooling_tower": "condenser",
  "mech.dry_cooler": "condenser",
};

/** Tone of the water of each loop. */
const LOOP_TONES: Readonly<Record<Loop, SchematicTone>> = {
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
