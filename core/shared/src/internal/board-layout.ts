// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "../model.ts";
import type { Proj } from "../proj.ts";
import { pickEach } from "./pick-point.ts";
import type { PlacedTag, PlacedTile, Schematic } from "./schematic.ts";

//////////////////////////////////////////////////////////////////////////
// boardLayout
//////////////////////////////////////////////////////////////////////////

/**
 * Return the board of `asset`, from its `points`: the layout of
 * every asset type with no flow of its own to follow, and of
 * every type whose own layout isn't built yet.
 *
 * A board is one row: the device, then a wire from it past one
 * tile for each of its readings. A point that is on or off is a
 * lamp, a percent is a gauge, and any other value is a reading.
 * The device takes the asset's run status, tagged below it, and
 * a badge for its first alarm or fault. Then the readings' tags
 * take turns above and below the wire, so tags in a row are
 * `2 * GAP` cells apart and a long name has room.
 *
 * It shows one point of each kind, as `pickEach` picks them, in
 * the order the asset has them, up to `MAX_READINGS`; the rest
 * are left to the list of every point.
 */
export function boardLayout(_proj: Proj, _asset: Asset, points: readonly Point[]): Schematic {
  const alarm = points.find(isAlarm);
  const shown = pickEach(points.filter((p) => !isAlarm(p)));
  const status = STATUS.map((re) => shown.find((p) => isOnOff(p) && re.test(p.type))).find((p) => p !== undefined);
  const readings = shown.filter((p) => p !== status).slice(0, MAX_READINGS);

  const tiles: PlacedTile[] = [{
    tile: "device", col: 0, row: LINE, turn: 0, tone: "run",
    slots: status === undefined ? {} : { main: status.id },
  }];
  const tags: PlacedTag[] = [];
  if (status !== undefined) tags.push(tag(status, 0, BELOW));

  readings.forEach((p, i) => {
    const col = (i + 1) * GAP;
    for (let c = col - GAP + 1; c < col; c++) tiles.push({ tile: "wire", col: c, row: LINE, turn: 0, slots: {} });
    const tile = isOnOff(p) ? "lamp" : p.unit === "%" ? "gauge" : "reading";
    tiles.push({
      tile, col, row: LINE, turn: 0, ...tile === "reading" ? {} : { tone: "run" as const },
      slots: { main: p.id },
    });
    tags.push(tag(p, col, i % 2 === 0 ? ABOVE : BELOW));
  });
  if (alarm !== undefined) tiles.push({ tile: "alarm", col: 0, row: LINE, turn: 0, slots: { main: alarm.id } });

  return {
    title: status !== undefined || readings.some(isOnOff) ? "Status and readings"
      : readings.length > 0 ? "Readings" : "No readings",
    cols: readings.length * GAP + 1,
    rows: 3,
    tiles,
    tags,
    links: [],
  };
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return the tag of point `p` in column `col` of row `row`,
 * captioned with its name, cut short if too long to fit.
 */
function tag(p: Point, col: number, row: number): PlacedTag {
  const label = p.name.length > MAX_LABEL ? `${p.name.slice(0, MAX_LABEL - 1).trimEnd()}…` : p.name;
  return { col, row, pointId: p.id, label, align: row === ABOVE ? "bottom" : "top" };
}

/** Return true if point `p` is on or off, or a named state. */
function isOnOff(p: Point): boolean {
  return p.kind === "bool" || p.kind === "enum";
}

/** Return true if point `p` is an alarm or a fault. */
function isAlarm(p: Point): boolean {
  return p.props.modifier === "alarm" || /(^|_)(alarm|fault)(_|$)/.test(p.type);
}

//////////////////////////////////////////////////////////////////////////
// Rules
//////////////////////////////////////////////////////////////////////////

/** Row of the tags above the wire. */
const ABOVE = 0;

/** Row of the device and the wire. */
const LINE = 1;

/** Row of the tags below the wire. */
const BELOW = 2;

/** Cells from one reading to the next. */
const GAP = 3;

/** Most readings a board shows. */
const MAX_READINGS = 6;

/** Longest caption, in characters, before it is cut short. */
const MAX_LABEL = 28;

/**
 * Point types that say whether a device runs, in order: its
 * run status, its run command, then whether it is enabled.
 */
const STATUS = [/(^|_)run_sensor$/, /(^|_)run_cmd$/, /(^|_)enable_sensor$/, /(^|_)enable_cmd$/];
