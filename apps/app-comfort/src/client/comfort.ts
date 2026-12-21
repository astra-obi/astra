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
 * its equipment that has one.
 */
export interface RoomPoints {
  /** Its air temperature. */
  temp?: Point;

  /**
   * Its temperature setpoints, from the same equipment as its
   * temperature.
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
    const temp = find([TEMP]);
    if (points.temp === undefined && temp !== undefined) {
      points.temp = take(temp.sourceId, temp.p);
      points.setpoints = all.filter((x) => x.p.type === SETPOINT).map((x) => take(x.sourceId, x.p));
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
 * point id. Its range is from its lowest setpoint to its
 * highest; with only one, a band either side of it: 2° in
 * Fahrenheit, 1° in Celsius.
 *
 * With no way yet to tell heating from cooling setpoints, nor
 * occupied from unoccupied, all of a room's setpoints count, so
 * a room with unoccupied setpoints reads a wider range.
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
  const sps = setpoints.flatMap((p) => num(p) ?? []);
  const unit = temp?.unit ?? setpoints[0]?.unit;
  const band = unit !== undefined && unit.includes("C") ? COMFORT_DEFAULTS.band.c : COMFORT_DEFAULTS.band.f;
  const r: Reading = {
    temp: num(temp),
    low: sps.length === 0 ? undefined : sps.length === 1 ? sps[0] - band : Math.min(...sps),
    high: sps.length === 0 ? undefined : sps.length === 1 ? sps[0] + band : Math.max(...sps),
    unit,
    humidity: num(humidity),
    co2: num(co2),
    occupied: isOccupied(occupied, num(occupied)),
  };
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) as Reading;
}

/**
 * Return whether value `v` of occupancy point `p` says
 * occupied: an enum by its state's name, "Occupied" but not
 * "Unoccupied"; else any value but 0.
 */
function isOccupied(p: Point | undefined, v: number | undefined): boolean | undefined {
  if (p === undefined || v === undefined) {
    return undefined;
  }
  const state = p.kind === "enum" ? p.enumStates?.find((s) => s.val === v) : undefined;
  return state === undefined ? v !== 0 : /^occ/i.test(state.name);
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
  if (r.temp !== undefined && r.high !== undefined && r.temp > r.high) {
    const by = r.temp - r.high;
    out.push({ kind: "warm", severity: by, reading: deg(r.temp), off: `${by.toFixed(1)}° above setpoint` });
  }
  if (r.temp !== undefined && r.low !== undefined && r.temp < r.low) {
    const by = r.low - r.temp;
    out.push({ kind: "cold", severity: by, reading: deg(r.temp), off: `${by.toFixed(1)}° below setpoint` });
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

/** Return how the temperature of reading `r` is. */
export function tempState(r: Reading): TempState {
  if (r.temp === undefined || (r.low === undefined && r.high === undefined)) {
    return "unknown";
  }
  if (r.high !== undefined && r.temp > r.high) {
    return "warm";
  }
  if (r.low !== undefined && r.temp < r.low) {
    return "cold";
  }
  return "ok";
}

/**
 * Return a rank for a room with `issues`, to list the worst
 * first: occupied rooms, or those not known to be empty, before
 * empty ones, then by their worst issue.
 */
export function rank(r: Reading, issues: readonly Issue[]): number {
  return (r.occupied === false ? 0 : 1000) + (issues[0]?.severity ?? 0);
}

//////////////////////////////////////////////////////////////////////////
// Format
//////////////////////////////////////////////////////////////////////////

/** Return temperature `v` in `unit`: "72.4 °F"; "–" if none. */
export function formatTemp(v: number | undefined, unit?: string): string {
  if (v === undefined) {
    return "–";
  }
  return unit === undefined ? v.toFixed(1) : `${v.toFixed(1)} ${unit}`;
}

/**
 * Return the range of reading `r`: "70–74 °F"; "–" if it has
 * none.
 */
export function formatRange(r: Reading): string {
  if (r.low === undefined || r.high === undefined) {
    return "–";
  }
  const n = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return `${n(r.low)}–${n(r.high)}${r.unit === undefined ? "" : ` ${r.unit}`}`;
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
