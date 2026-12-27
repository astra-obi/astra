// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point } from "../model.ts";

//////////////////////////////////////////////////////////////////////////
// pickPoint
//////////////////////////////////////////////////////////////////////////

/**
 * Return the point a schematic shows for the first of `types`
 * that `points` has, or undefined if it has none of them.
 *
 * Controllers often hold several copies of one value: the one in
 * control now, a local one, one from the BAS, and limits and
 * alarms around it. A schematic shows one. It prefers the one in
 * control now if it is marked so, else the plain one, then one
 * for when a space is in use, then a local one. A point for one
 * mode, stage, or phase comes after one for the whole. Limits,
 * alarms, and setpoints for when a space is empty are never
 * picked.
 */
export function pickPoint(points: readonly Point[], types: readonly string[]): Point | undefined {
  for (const type of types) {
    const found = points.filter((p) => p.type === type && isMain(p));
    if (found.length > 0) {
      return found.reduce((best, p) => rank(p) < rank(best) ? p : best);
    }
  }
  return undefined;
}

/**
 * Return the alarm points in `points` of any of `types`, such as
 * a high flow alarm on "discharge_air_flow_sensor".
 */
export function alarmPoints(points: readonly Point[], types: readonly string[]): Point[] {
  return points.filter((p) => p.props.modifier === "alarm" && types.includes(p.type));
}

/** Return true if point `p` is an alarm or a fault. */
export function isAlarm(p: Point): boolean {
  return p.props.modifier === "alarm" || /(^|_)(alarm|fault)(_|$)/.test(p.type);
}

/**
 * Return the point a schematic shows of each kind in `points`,
 * in the order the kinds first appear, chosen as `pickPoint`
 * chooses. Points are one kind if they share a type, mode,
 * stage, and direction. A command is left out if `points` has
 * its sensor too, such as "damper_cmd" beside "damper_sensor".
 */
export function pickEach(points: readonly Point[]): Point[] {
  const main = points.filter(isMain);
  const best = new Map<string, Point>();
  for (const p of main) {
    if (hasSensor(p, main)) continue;
    const key = [p.type, p.props.mode, p.props.stage, p.props.direction].join("|");
    const had = best.get(key);
    if (had === undefined || rank(p) < rank(had)) best.set(key, p);
  }
  return [...best.values()];
}

/**
 * Return true if point `p` is a command, such as "damper_cmd",
 * and `points` has its sensor too: "damper_sensor", or for a
 * speed, "fan_speed_feedback_sensor".
 */
function hasSensor(p: Point, points: readonly Point[]): boolean {
  if (!p.type.endsWith("_cmd")) return false;
  const base = p.type.slice(0, -"_cmd".length);
  const sensors = [`${base}_sensor`, `${base}_feedback_sensor`];
  return points.some((x) => sensors.includes(x.type));
}

/**
 * Return true if point `p` might be what a schematic shows: not
 * an alarm, a limit, an offset, a runtime, a simulation, or a
 * setpoint for when a space is empty or on standby.
 */
function isMain(p: Point): boolean {
  const { modifier, limit, schedule, simulation } = p.props;
  return limit === undefined
    && simulation === undefined
    && !["alarm", "offset", "runtime"].includes(modifier ?? "")
    && !["unoccupied", "standby"].includes(schedule ?? "");
}

/**
 * Return how much point `p` is preferred among copies of one
 * value, lower first.
 */
function rank(p: Point): number {
  const { modifier, schedule, mode, stage, direction, phase } = p.props;
  const copy = modifier === "effective" ? 0
    : modifier === "local" ? 3
    : schedule !== undefined ? 2
    : 1;
  const part = mode !== undefined || stage !== undefined || direction !== undefined
    || (phase !== undefined && !WHOLE_PHASES.includes(phase));
  return copy + (part ? 10 : 0);
}

/** Phases that stand for all three: the total or an average. */
const WHOLE_PHASES = ["total", "avg", "line_avg"];
