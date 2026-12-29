// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point, System } from "../model.ts";
import type { Proj } from "../proj.ts";
import { outsideAirOf } from "./outside-air.ts";
import { isAlarm, pickPoint } from "./pick-point.ts";
import type { PlacedLink, SchematicTone } from "./schematic.ts";
import { carriedBy, feedersOf, isAway, systemParts, type SystemParts } from "./system-parts.ts";

//////////////////////////////////////////////////////////////////////////
// feederLinks
//////////////////////////////////////////////////////////////////////////

/**
 * Return links to what feeds `asset`, each placed where it
 * joins the drawing, at the cells in `at`: what feeds it air at
 * its inlet, but never return air, as a return main's is; and
 * each system of water that feeds it under the coil the water
 * serves. Hot water serves the heating coil, and chilled or
 * condenser water the cooling coil. What has nowhere to join, or
 * is in no system, so may carry anything, gets no link, and a
 * page lists it apart.
 *
 * A system of water gets one link, named for it, however many
 * pumps it has, as which pump runs is the plant's concern, not
 * the coil's. It goes to the system, or to the first by name of
 * what makes its water, if a page has none for systems. It takes
 * the tone of its water, and the points that say whether the
 * water moves, so a page can show it flowing while it does.
 *
 * The links under one coil are `LINK_GAP` cells apart, centred
 * under it, but never nearer than that to the links under the
 * coil before it.
 */
export function feederLinks(proj: Proj, asset: Asset, at: FeederCells): PlacedLink[] {
  const links: PlacedLink[] = [];
  const air = airTo(proj, asset);
  if (air !== undefined && at.inlet !== undefined) {
    links.push({ ...air, feeds: "air", ...at.inlet, labelCol: at.inlet.col, pointIds: [] });
  }

  const water = waterTo(proj, asset);
  const coils = [
    { cell: at.heat, loops: ["hot_water"] },
    { cell: at.cool, loops: ["chilled_water", "condenser_water"] },
  ].flatMap(({ cell, loops }) => {
    const found = loops.flatMap((loop) => water.filter((s) => s.props.fluid_loop === loop));
    return cell === undefined || found.length === 0 ? [] : [{ cell, found }];
  }).sort((a, b) => a.cell.col - b.cell.col);
  let next = -Infinity;
  for (const { cell, found } of coils) {
    const start = Math.max(cell.col - (found.length - 1) * LINK_GAP / 2, next);
    found.forEach((system, i) => {
      const parts = systemParts(proj, system);
      const maker = parts.makers[0];
      links.push({
        ...maker === undefined ? {} : { assetId: maker.id }, systemId: system.id,
        label: system.name, feeds: "water", ...cell, labelCol: start + i * LINK_GAP,
        tone: loopTone(system), pointIds: flowPoints(proj, parts),
      });
    });
    next = start + found.length * LINK_GAP;
  }
  return links;
}

/**
 * Return where an air link to `asset` goes, and its name: to the
 * outside air system it is in, as that has a page of its own, or
 * else to `asset` itself.
 */
export function airLink(proj: Proj, asset: Asset): Pick<PlacedLink, "assetId" | "systemId" | "label"> {
  const outside = outsideAirOf(proj, asset);
  return outside === undefined ? { assetId: asset.id, label: asset.name }
    : { assetId: asset.id, systemId: outside.id, label: outside.name };
}

/**
 * Return the tone of the water of `system`, or undefined if its
 * `fluid_loop` doesn't say what it is.
 */
export function loopTone(system: System): SchematicTone | undefined {
  return LOOP_TONES[system.props.fluid_loop ?? ""];
}

/**
 * Return the ids of the points that say whether the water of a
 * system of `parts` moves: whether each of its pumps runs. With
 * no pumps, it is each pump that what makes its water has points
 * for, as a boiler may for its own, but not a cooling tower's,
 * which may only spray it; or if none has any, whether each of
 * what makes it runs.
 */
export function flowPoints(proj: Proj, { makers, pumps }: SystemParts): string[] {
  const pointsOf = (a: Asset) => a.sourceIds.flatMap((id) => proj.points(id));
  if (pumps.length > 0) return pumps.flatMap((a) => pickPoint(pointsOf(a), PUMP_RUN)?.id ?? []);
  const own = makers.filter((a) => a.type !== "mech.ct").flatMap(pointsOf)
    .filter((p) => p.type === "pump_run_sensor" && !isAlarm(p));
  return own.length > 0 ? own.map((p) => p.id) : makers.flatMap((a) => runPoint(a, pointsOf(a))?.id ?? []);
}

/**
 * Return the point of `points` that says whether `asset`, which
 * makes or pumps water, runs; undefined if none does.
 */
export function runPoint(asset: Asset, points: readonly Point[]): Point | undefined {
  return pickPoint(points, asset.type === "mech.pump" ? PUMP_RUN : MAKER_RUN);
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return where the link to what feeds `asset` air goes, and its
 * name: the first asset in a system of air to feed it any but
 * return air, or else the first such system to feed it as a
 * whole; undefined if none does.
 */
function airTo(proj: Proj, asset: Asset): Pick<PlacedLink, "assetId" | "systemId" | "label"> | undefined {
  const feeder = feedersOf(proj, asset).find((f) => !isAway(f) && carriedBy(proj, f).some((s) => s.type === "air"));
  if (feeder !== undefined) return airLink(proj, feeder);
  const system = asset.fedBySystemIds.flatMap((id) => proj.system(id) ?? []).find((s) => s.type === "air");
  if (system === undefined) return undefined;
  const { head } = systemParts(proj, system);
  return { ...head === undefined ? {} : { assetId: head.id }, systemId: system.id, label: system.name };
}

/**
 * Return the systems of water that feed `asset`, each once: as a
 * whole, or by an asset in one, as a sole boiler may.
 */
function waterTo(proj: Proj, asset: Asset): System[] {
  const whole = asset.fedBySystemIds.flatMap((id) => proj.system(id) ?? []);
  const by = feedersOf(proj, asset).flatMap((f) => carriedBy(proj, f));
  return [...new Set([...whole, ...by])].filter((s) => s.type === "water");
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

//////////////////////////////////////////////////////////////////////////
// Rules
//////////////////////////////////////////////////////////////////////////

/** Cells between the names of the links under one coil. */
const LINK_GAP = 2;

/** Tone of the water of a system, by its `fluid_loop`. */
const LOOP_TONES: Readonly<Record<string, SchematicTone>> = {
  hot_water: "hot",
  domestic_hot_water: "hot",
  chilled_water: "chilled",
  condenser_water: "condenser",
};

/**
 * Point types of a boiler, chiller, or the like running, in
 * order; a cooler's fans say whether it does.
 */
const MAKER_RUN = ["run_sensor", "run_cmd", "enable_sensor", "enable_cmd", "fan_run_sensor", "fan_run_cmd"];

/** Point types of a pump running, in order. */
const PUMP_RUN = ["pump_run_sensor", "run_sensor", "pump_run_cmd", "run_cmd", "enable_sensor", "enable_cmd",
  "pump_speed_sensor", "pump_speed_cmd"];
