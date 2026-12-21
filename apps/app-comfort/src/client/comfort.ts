// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point, PointVal, Space } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";

//////////////////////////////////////////////////////////////////////////
// Room
//////////////////////////////////////////////////////////////////////////

/**
 * A room, and the equipment and points that tell how it is for
 * the people in it.
 */
export interface Room {
  /** The room. */
  space: Space;

  /** The floor, or other space, the room is in, if any. */
  parent?: Space;

  /** The equipment serving the room: its VAV, say. */
  assets: Asset[];

  /** The points that tell how the room is. */
  points: RoomPoints;

  /** The sources of those points, to read their values. */
  sourceIds: string[];
}

/**
 * The points that tell how a room is, each from the first of
 * its equipment that has one: its effective temperature, the
 * one in control, if it has more than one.
 */
export interface RoomPoints {
  /** Its air temperature. */
  temp?: Point;

  /**
   * The temperature setpoints that give its range, from the
   * same equipment as its temperature (see rangeSetpoints).
   */
  setpoints: Point[];

  /** Its relative humidity. */
  humidity?: Point;

  /** Its CO₂ level. */
  co2?: Point;

  /** Whether it is occupied. */
  occupied?: Point;
}

/**
 * Return the rooms of `proj`, by name, or only those inside
 * space `within`, at any depth. A room is a space with no
 * spaces inside it, served by equipment: through its own fed by
 * list, else through the zones that feed it. A space with
 * equipment only located in it, such as a mechanical room, is
 * not a room here.
 */
export function roomsOf(proj: Proj, within?: string): Room[] {
  const spaces = [...proj.spaces()];
  const parents = new Set(spaces.flatMap((s) => s.parentSpaceId ?? []));
  const zones = [...proj.zones()];
  const rooms: Room[] = [];
  for (const space of spaces) {
    if (parents.has(space.id) || (within !== undefined && !isInside(proj, space, within))) {
      continue;
    }
    const ids = space.fedByAssetIds.length > 0
      ? space.fedByAssetIds
      : zones.filter((z) => z.feedsSpaceIds.includes(space.id)).flatMap((z) => z.fedByAssetIds);
    const assets = [...new Set(ids)].flatMap((id) => proj.asset(id) ?? []);
    if (assets.length === 0) {
      continue;
    }
    const { points, sourceIds } = roomPoints(proj, assets);
    const parent = space.parentSpaceId === undefined ? undefined : proj.space(space.parentSpaceId);
    rooms.push({ space, ...(parent && { parent }), assets, points, sourceIds });
  }
  return rooms.sort((a, b) => collator.compare(a.space.name, b.space.name));
}

/**
 * Return the points of a room served by `assets`, and the
 * sources they come from.
 */
function roomPoints(proj: Proj, assets: readonly Asset[]): { points: RoomPoints; sourceIds: string[] } {
  const points: RoomPoints = { setpoints: [] };
  const sourceIds = new Set<string>();
  const take = (sourceId: string, p: Point) => {
    sourceIds.add(sourceId);
    return p;
  };
  for (const asset of assets) {
    const all = asset.sourceIds.flatMap((sourceId) => proj.points(sourceId).map((p) => ({ sourceId, p })));
    const find = (types: readonly string[]) => all.find((x) => types.includes(x.p.type));
    const temps = all.filter((x) => x.p.type === TEMP);
    const temp = temps.find((x) => x.p.props.modifier === "effective") ?? temps[0];
    if (points.temp === undefined && temp !== undefined) {
      points.temp = take(temp.sourceId, temp.p);
      const setpoints = all.filter((x) => x.p.type === SETPOINT);
      const chosen = new Set(rangeSetpoints(setpoints.map((x) => x.p)));
      points.setpoints = setpoints.filter((x) => chosen.has(x.p)).map((x) => take(x.sourceId, x.p));
    }
    const humidity = find(HUMIDITY);
    if (points.humidity === undefined && humidity !== undefined) {
      points.humidity = take(humidity.sourceId, humidity.p);
    }
    const co2 = find(CO2);
    if (points.co2 === undefined && co2 !== undefined) {
      points.co2 = take(co2.sourceId, co2.p);
    }
    const occupied = find(OCCUPIED);
    if (points.occupied === undefined && occupied !== undefined) {
      points.occupied = take(occupied.sourceId, occupied.p);
    }
  }
  return { points, sourceIds: [...sourceIds] };
}

/**
 * Return the setpoints of `all` that give a room's range: its
 * effective heating and cooling setpoints, the ones in control
 * now, if it has either; else its one effective setpoint; else
 * every setpoint but those only for when it is unoccupied; else
 * every one.
 */
function rangeSetpoints(all: readonly Point[]): Point[] {
  const effective = all.filter((p) => p.props.modifier === "effective");
  const moded = effective.filter(isModed);
  if (moded.length > 0) {
    return moded;
  }
  if (effective.length > 0) {
    return [effective[0]];
  }
  const occupied = all.filter((p) => p.props.schedule !== "unoccupied");
  return occupied.length > 0 ? occupied : [...all];
}

/** Return whether setpoint `p` is for heating or cooling. */
function isModed(p: Point): boolean {
  return p.props.mode === "heating" || p.props.mode === "cooling";
}

/**
 * Return true if `space` is inside space `id`, at any depth;
 * false, not stuck, if the spaces loop.
 */
function isInside(proj: Proj, space: Space, id: string): boolean {
  const seen = new Set<string>();
  for (let s: Space | undefined = space; s !== undefined && !seen.has(s.id); s = proj.space(s.parentSpaceId ?? "")) {
    if (s.parentSpaceId === id) {
      return true;
    }
    seen.add(s.id);
  }
  return false;
}

//////////////////////////////////////////////////////////////////////////
// Defaults
//////////////////////////////////////////////////////////////////////////

/**
 * What Comfort assumes where the model doesn't say; the Comfort
 * guide lists them, under Defaults.
 */
export const COMFORT_DEFAULTS = {
  /** The band either side of a room's only setpoint, by unit. */
  band: { f: 2, c: 1 },

  /**
   * How far past its range, by unit, a room's temperature can
   * be before it is too warm or too cold: about as close as its
   * controls hold it to a setpoint.
   */
  tolerance: { f: 1, c: 0.5 },

  /**
   * When a room with no occupancy point counts as occupied: on
   * `days`, 1 Monday to 7 Sunday, from hour `start` until hour
   * `end`, in the project's time zone.
   */
  occupied: { days: [1, 2, 3, 4, 5], start: 7, end: 18 },

  /** Most CO₂, in ppm, before a room is stuffy. */
  co2: 1000,

  /** The range of relative humidity, in percent. */
  humidity: [30, 60],
} as const;

//////////////////////////////////////////////////////////////////////////
// Reading
//////////////////////////////////////////////////////////////////////////

/**
 * How a room is now: its points' current values, each
 * `undefined` if it has no such point, or no value for it.
 */
export interface Reading {
  /** Its air temperature. */
  temp?: number;

  /** The lowest temperature it should be. */
  low?: number;

  /** The highest temperature it should be. */
  high?: number;

  /** The unit of its temperature and setpoints: "°F". */
  unit?: string;

  /** Its relative humidity, in percent. */
  humidity?: number;

  /** Its CO₂ level, in ppm. */
  co2?: number;

  /** Whether it is occupied. */
  occupied?: boolean;
}

/**
 * Return how `room` is, from the current values `vals`, by
 * point id. With heating or cooling setpoints, its range runs
 * from its heating setpoint up to its cooling one, open at the
 * end it has none of. Else it runs from its lowest setpoint to
 * its highest; with only one, a band either side of it: 2° in
 * Fahrenheit, 1° in Celsius.
 */
export function readingOf(room: Room, vals: ReadonlyMap<string, PointVal>): Reading {
  return readingBy(room, (p) => {
    const v = vals.get(p.id);
    return v?.status === "ok" && typeof v.val === "number" ? v.val : undefined;
  });
}

/**
 * Return how `room` is, as `readingOf` does, with `valOf`
 * returning each point's value, or `undefined` if it has none:
 * from live values, or from trends at one time.
 */
export function readingBy(room: Room, valOf: (p: Point) => number | undefined): Reading {
  const num = (p: Point | undefined) => (p === undefined ? undefined : valOf(p));
  const { temp, setpoints, humidity, co2, occupied } = room.points;
  const unit = temp?.unit ?? setpoints[0]?.unit;
  const r: Reading = {
    temp: num(temp),
    ...rangeOf(setpoints, num, unit),
    unit,
    humidity: num(humidity),
    co2: num(co2),
    occupied: isOccupied(occupied, num(occupied)),
  };
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) as Reading;
}

/**
 * Return the range of `setpoints`, valued by `num`, in `unit`,
 * as `readingOf` says: no end it has no value for.
 */
function rangeOf(
  setpoints: readonly Point[],
  num: (p: Point) => number | undefined,
  unit: string | undefined,
): { low?: number; high?: number } {
  const vals = (ps: readonly Point[]) => ps.flatMap((p) => num(p) ?? []);
  const extreme = (vs: number[], f: (...v: number[]) => number) => (vs.length === 0 ? undefined : f(...vs));
  if (setpoints.some(isModed)) {
    return {
      low: extreme(vals(setpoints.filter((p) => p.props.mode === "heating")), Math.min),
      high: extreme(vals(setpoints.filter((p) => p.props.mode === "cooling")), Math.max),
    };
  }
  const sps = vals(setpoints);
  if (sps.length === 1) {
    const band = byUnit(COMFORT_DEFAULTS.band, unit);
    return { low: sps[0] - band, high: sps[0] + band };
  }
  return { low: extreme(sps, Math.min), high: extreme(sps, Math.max) };
}

/**
 * Return whether value `v` of occupancy point `p` says
 * occupied: an enum by its state's name, "Occupied" but not
 * "Unoccupied"; else any value but 0. Return `undefined` for
 * an enum value with no state, since enums number their
 * states from 0 or 1 by protocol, and a guess could read
 * occupancy backwards.
 */
function isOccupied(p: Point | undefined, v: number | undefined): boolean | undefined {
  if (p === undefined || v === undefined) {
    return undefined;
  }
  if (p.kind !== "enum") {
    return v !== 0;
  }
  const state = p.enumStates?.find((s) => s.val === v);
  return state === undefined ? undefined : /^occ/i.test(state.name);
}

//////////////////////////////////////////////////////////////////////////
// Issues
//////////////////////////////////////////////////////////////////////////

/** What can be wrong with a room. */
export type IssueKind = "warm" | "cold" | "co2" | "dry" | "humid";

/** Something wrong with a room now. */
export interface Issue {
  /** What is wrong. */
  kind: IssueKind;

  /**
   * How far past its limit, to rank issues: degrees, or as bad
   * as that for air.
   */
  severity: number;

  /** The reading: "76.0 °F". */
  reading: string;

  /** How far out, against what: "2.0° above setpoint". */
  off: string;
}


/**
 * Return the issues of reading `r`, worst first: warmer or
 * colder than its range, too much CO₂, too dry or too humid;
 * none if it is comfortable.
 */
export function issuesOf(r: Reading): Issue[] {
  const out: Issue[] = [];
  const deg = (v: number) => (r.unit === undefined ? v.toFixed(1) : `${v.toFixed(1)} ${r.unit}`);
  const off = tempOff(r);
  if (r.temp !== undefined && off !== undefined && off > 0) {
    out.push({ kind: "warm", severity: off, reading: deg(r.temp), off: `${off.toFixed(1)}° above setpoint` });
  }
  if (r.temp !== undefined && off !== undefined && off < 0) {
    out.push({ kind: "cold", severity: -off, reading: deg(r.temp), off: `${(-off).toFixed(1)}° below setpoint` });
  }
  if (r.co2 !== undefined && r.co2 > COMFORT_DEFAULTS.co2) {
    out.push({
      kind: "co2",
      // 100 ppm over is as bad as a degree out
      severity: (r.co2 - COMFORT_DEFAULTS.co2) / 100,
      reading: `CO₂ ${formatCo2(r.co2)}`,
      off: `above ${COMFORT_DEFAULTS.co2.toLocaleString()}`,
    });
  }
  const [lo, hi] = COMFORT_DEFAULTS.humidity;
  if (r.humidity !== undefined && (r.humidity < lo || r.humidity > hi)) {
    const dry = r.humidity < lo;
    out.push({
      kind: dry ? "dry" : "humid",
      // 5% out is as bad as a degree
      severity: (dry ? lo - r.humidity : r.humidity - hi) / 5,
      reading: `Humidity ${formatHumidity(r.humidity)}`,
      off: dry ? `below ${lo}` : `above ${hi}`,
    });
  }
  return out.sort((a, b) => b.severity - a.severity);
}

/**
 * How a room's temperature is: in its range, too warm, too
 * cold, or unknown, without a temperature or a range to
 * compare it to.
 */
export type TempState = "ok" | "warm" | "cold" | "unknown";

/**
 * Return how the temperature of reading `r` is: too warm or
 * too cold only once it is past its range by more than the
 * tolerance.
 */
export function tempState(r: Reading): TempState {
  const off = tempOff(r);
  if (off === undefined) {
    return "unknown";
  }
  return off > 0 ? "warm" : off < 0 ? "cold" : "ok";
}

/**
 * Return how far out of range the temperature of reading `r`
 * is, in steps, as a heatmap shows it: 1 to 3 if too warm,
 * -1 to -3 if too cold, by how far from its setpoint (see
 * HEAT_STEPS); 0 if in range; `undefined` if unknown.
 */
export function tempHeat(r: Reading): number | undefined {
  const off = tempOff(r);
  if (off === undefined || off === 0) {
    return off;
  }
  const [one, two] = byUnit(HEAT_STEPS, r.unit);
  const by = Math.abs(off);
  return Math.sign(off) * (by <= one ? 1 : by <= two ? 2 : 3);
}

/**
 * Return how far the temperature of reading `r` is past its
 * range: above it if positive, below it if negative, measured
 * from the setpoint; 0 if it is in range, or within the
 * tolerance of it; `undefined` without a temperature or range.
 */
function tempOff(r: Reading): number | undefined {
  if (r.temp === undefined || (r.low === undefined && r.high === undefined)) {
    return undefined;
  }
  const tolerance = byUnit(COMFORT_DEFAULTS.tolerance, r.unit);
  if (r.high !== undefined && r.temp > r.high + tolerance) {
    return r.temp - r.high;
  }
  if (r.low !== undefined && r.temp < r.low - tolerance) {
    return r.temp - r.low;
  }
  return 0;
}

/**
 * Return the Celsius or Fahrenheit one of `v`, by `unit`:
 * Fahrenheit unless `unit` is Celsius.
 */
function byUnit<T>(v: { readonly f: T; readonly c: T }, unit: string | undefined): T {
  return unit !== undefined && unit.includes("C") ? v.c : v.f;
}

/** What each temperature state is called. */
export const STATE_LABELS: Readonly<Record<TempState, string>> = {
  ok: "In range",
  warm: "Too warm",
  cold: "Too cold",
  unknown: "No reading",
};

/**
 * Return a rank for a room with `issues`, to list the worst
 * first: occupied rooms, or those not known to be empty, before
 * empty ones, then by their worst issue.
 */
export function rank(r: Reading, issues: readonly Issue[]): number {
  return (r.occupied === false ? 0 : 1000) + (issues[0]?.severity ?? 0);
}

//////////////////////////////////////////////////////////////////////////
// Scores
//////////////////////////////////////////////////////////////////////////

/**
 * How comfortable some rooms have been: the share of their
 * occupied time in range, today so far and on each of the 7
 * days before, as the Comfort guide defines it under Comfort
 * score.
 */
export interface Rollup {
  /** Today so far, in the project's time zone. */
  today: DayScore;

  /** The 7 days before today, oldest first. */
  days: DayScore[];

  /** The 7 days before today, all together. */
  week: Score;

  /** Each floor the rooms are on, by name, with its scores. */
  floors: FloorScore[];

  /** When today's trends were read, in ms since the epoch. */
  at: number;
}

/** A score over some time. */
export interface Score {
  /** The samples in range. */
  inRange: number;

  /** The samples counted. */
  counted: number;

  /**
   * The samples in range as a percent of those counted, or
   * `null` if none were.
   */
  pct: number | null;
}

/** A score over one day. */
export interface DayScore extends Score {
  /** The day: "2026-12-21". */
  date: string;
}

/** The scores of the rooms on one floor. */
export interface FloorScore {
  /** The floor's space id. */
  id: string;

  /** The floor's name. */
  name: string;

  /** Its score today so far. */
  today: Score;

  /** Its score over the 7 days before today. */
  week: Score;
}

//////////////////////////////////////////////////////////////////////////
// Format
//////////////////////////////////////////////////////////////////////////

/**
 * Return score `s` as a percent: "86%"; "–" if nothing was
 * counted. Never "100%" unless every sample was in range, nor
 * "0%" unless none was.
 */
export function formatPct(s: Score): string {
  if (s.pct === null) {
    return "–";
  }
  const n = Math.min(Math.max(Math.round(s.pct), s.inRange > 0 ? 1 : 0), s.inRange < s.counted ? 99 : 100);
  return `${n}%`;
}

/** Return temperature `v` in `unit`: "72.4 °F"; "–" if none. */
export function formatTemp(v: number | undefined, unit?: string): string {
  if (v === undefined) {
    return "–";
  }
  return unit === undefined ? v.toFixed(1) : `${v.toFixed(1)} ${unit}`;
}

/**
 * Return the range of reading `r`: "70–74 °F", or with one end,
 * "≥ 60 °F" or "≤ 78 °F"; "–" if it has none.
 */
export function formatRange(r: Reading): string {
  const n = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  const unit = r.unit === undefined ? "" : ` ${r.unit}`;
  if (r.low !== undefined && r.high !== undefined) {
    return `${n(r.low)}–${n(r.high)}${unit}`;
  }
  if (r.low !== undefined) {
    return `≥ ${n(r.low)}${unit}`;
  }
  return r.high === undefined ? "–" : `≤ ${n(r.high)}${unit}`;
}

/** Return humidity `v`: "45 %". */
export function formatHumidity(v: number): string {
  return `${Math.round(v)} %`;
}

/** Return CO₂ level `v`: "1,240 ppm". */
export function formatCo2(v: number): string {
  return `${Math.round(v).toLocaleString()} ppm`;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * How far from its setpoint, by unit, a room out of range is a
 * step hotter or colder on a heatmap: up to the first, step 1;
 * up to the second, step 2; past it, step 3.
 */
const HEAT_STEPS: { readonly f: readonly number[]; readonly c: readonly number[] } = { f: [2, 3], c: [1, 1.5] };

/** Point type of a room's air temperature. */
const TEMP = "zone_air_temp_sensor";

/** Point type of a room's temperature setpoints. */
const SETPOINT = "zone_air_temp_setpoint";

/** Point types of a room's humidity, best first. */
const HUMIDITY = ["zone_air_humidity_sensor", "air_humidity_sensor"];

/** Point types of a room's CO₂ level, best first. */
const CO2 = ["zone_co2_sensor", "co2_sensor"];

/** Point types of whether a room is occupied, best first. */
const OCCUPIED = ["zone_occ_sensor", "occ_sensor", "occ_mode_sensor"];

/** Point types of every point a room shows (see roomsOf). */
export const ROOM_POINT_TYPES: readonly string[] = [TEMP, SETPOINT, ...HUMIDITY, ...CO2, ...OCCUPIED];

/**
 * Compare names as people read them: "Room 2" before
 * "Room 10".
 */
export const collator = new Intl.Collator(undefined, { numeric: true });
