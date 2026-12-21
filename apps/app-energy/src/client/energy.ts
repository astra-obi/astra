// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { ianaTz } from "@astra-obi/shared/tz";

//////////////////////////////////////////////////////////////////////////
// MeterNode
//////////////////////////////////////////////////////////////////////////

/**
 * A meter in the project's meter tree, with the meters it
 * feeds: a main meter, with its submeters under it.
 */
export interface MeterNode {
  /** The meter. */
  asset: Asset;

  /** Meters it feeds, by name. */
  children: MeterNode[];
}

//////////////////////////////////////////////////////////////////////////
// Meters
//////////////////////////////////////////////////////////////////////////

/**
 * Novant's meter types: electricity, gas, water, and thermal
 * (BTU).
 */
export const METER_TYPES: ReadonlySet<string> = new Set([
  "elec.meter",
  "mech.gas_meter",
  "mech.water_meter",
  "mech.btu_meter",
]);

/** Return true if `asset` is a meter, by its type. */
export function isMeter(asset: Asset): boolean {
  return METER_TYPES.has(asset.type);
}

/**
 * Return the project's meters as a tree: each under the first
 * meter upstream that feeds it, and the rest at the top; each
 * level by name. A loop of meters feeding each other stops
 * where it would repeat.
 */
export function meterTree(proj: Proj): MeterNode[] {
  const meters = [...proj.assets()].filter(isMeter).sort((a, b) => collator.compare(a.name, b.name));
  const ids = new Set(meters.map((m) => m.id));
  const parentOf = (m: Asset) => m.fedByAssetIds.find((id) => id !== m.id && ids.has(id));
  const node = (m: Asset, path: ReadonlySet<string>): MeterNode => ({
    asset: m,
    children: meters
      .filter((c) => parentOf(c) === m.id && !path.has(c.id))
      .map((c) => node(c, new Set([...path, m.id]))),
  });
  return meters.filter((m) => parentOf(m) === undefined).map((m) => node(m, new Set()));
}

/**
 * Return the nodes from the top of `tree` down to meter `id`,
 * it last; empty if it is not in the tree.
 */
export function meterPath(tree: readonly MeterNode[], id: string): MeterNode[] {
  for (const n of tree) {
    if (n.asset.id === id) {
      return [n];
    }
    const below = meterPath(n.children, id);
    if (below.length > 0) {
      return [n, ...below];
    }
  }
  return [];
}

/** Return every node of `tree`, each before those under it. */
export function flatten(tree: readonly MeterNode[]): MeterNode[] {
  return tree.flatMap((n) => [n, ...flatten(n.children)]);
}

/**
 * Return the name of the icon for meter type `type`: a bolt for
 * electricity, a flame for gas, a drop for water, and a gauge
 * for the rest.
 */
export function meterIcon(type: string): string {
  switch (type) {
    case "elec.meter":       return "bolt";
    case "mech.gas_meter":   return "flame";
    case "mech.water_meter": return "droplet";
    default:                 return "gauge";
  }
}

//////////////////////////////////////////////////////////////////////////
// MeterPoints
//////////////////////////////////////////////////////////////////////////

/**
 * A meter's two points: what it draws now, its demand, and the
 * running total of what it has used.
 */
export interface MeterPoints {
  /** Its demand, such as kW; `undefined` if it has none. */
  demand?: Point;

  /** Its running total, such as kWh; `undefined` if it has none. */
  total?: Point;
}

/**
 * Point types of a meter's demand, by meter kind, in the order
 * looked for: electricity, thermal, gas, water.
 */
export const DEMAND_TYPES: readonly string[] = [
  "elec_power_sensor",
  "thermal_power_sensor",
  "gas_flow_sensor",
  "water_flow_sensor",
];

/**
 * Point types of a meter's running total, by meter kind, in the
 * order looked for.
 */
export const TOTAL_TYPES: readonly string[] = [
  "elec_energy_sensor",
  "thermal_energy_sensor",
  "gas_energy_sensor",
  "gas_volume_sensor",
  "water_volume_sensor",
];

/**
 * Return the demand and running total points of meter `asset`:
 * the first of each in type order, from any of its sources.
 */
export function meterPoints(proj: Proj, asset: Asset): MeterPoints {
  const points = asset.sourceIds.flatMap((id) => proj.points(id));
  const first = (types: readonly string[]) => {
    for (const t of types) {
      const p = points.find((x) => x.type === t);
      if (p !== undefined) return p;
    }
    return undefined;
  };
  return { demand: first(DEMAND_TYPES), total: first(TOTAL_TYPES) };
}

//////////////////////////////////////////////////////////////////////////
// Readings
//////////////////////////////////////////////////////////////////////////

/**
 * Return how much a running total went up over `vals`: the last
 * minus the first, gaps skipped; `null` if it has none. Never
 * less than zero, so a meter reset reads as nothing used.
 */
export function usedOver(vals: readonly (number | null)[]): number | null {
  const nums = vals.filter((v) => v !== null);
  if (nums.length === 0) {
    return null;
  }
  return Math.max(0, nums[nums.length - 1] - nums[0]);
}

/** Return the highest of `vals`, gaps skipped; `null` if none. */
export function peakOf(vals: readonly (number | null)[]): number | null {
  const nums = vals.filter((v) => v !== null);
  return nums.length === 0 ? null : Math.max(...nums);
}

/**
 * Return what a meter used that none of its submeters measured:
 * `used` less all of `subs`; `null` if it has no submeters, or
 * any of the uses is not known.
 */
export function unmetered(used: number | null, subs: readonly (number | null)[]): number | null {
  if (used === null || subs.length === 0 || subs.some((s) => s === null)) {
    return null;
  }
  return Math.max(0, used - subs.reduce<number>((a, b) => a + (b ?? 0), 0));
}

/**
 * Return the vals in `vals` timed on day `day` ("YYYY-MM-DD") in
 * time zone `tz`, by their `ts`, and no later than `until`.
 */
export function valsOn(
  ts: readonly number[],
  vals: readonly (number | null)[],
  day: string,
  tz: string,
  until = Infinity,
): (number | null)[] {
  const dateOf = dates(tz);
  return vals.filter((_, i) => ts[i] <= until && dateOf(ts[i]) === day);
}

/** Return the date of `ms` in time zone `tz`: "2026-12-21". */
export function dateOf(ms: number, tz: string): string {
  return dates(tz)(ms);
}

/** Return the date `n` days after `day`, both "YYYY-MM-DD". */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Return `val` in `unit`, with at most `digits` decimals:
 * "1,234 kWh", or "–" if `null`.
 */
export function formatAmount(val: number | null, unit?: string, digits = 0): string {
  if (val === null) {
    return "–";
  }
  const n = val.toLocaleString(undefined, { maximumFractionDigits: digits });
  return unit ? `${n} ${unit}` : n;
}

/**
 * Return how `now` compares with `before`, as a whole percent
 * up or down: 12 for 12% more, -5 for 5% less; `null` if
 * either is not known, or `before` is zero.
 */
export function changeOf(now: number | null, before: number | null): number | null {
  if (now === null || before === null || before <= 0) {
    return null;
  }
  return Math.round(((now - before) / before) * 100);
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return a function that returns the date of a time in ms, in
 * time zone `tz`, as "YYYY-MM-DD".
 */
function dates(tz: string): (ms: number) => string {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: ianaTz(tz), year: "numeric", month: "2-digit", day: "2-digit",
  });
  return (ms) => {
    const parts = Object.fromEntries(format.formatToParts(ms).map((p) => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
}

/** Compare names as people read them: "Meter 2" before "Meter 10". */
const collator = new Intl.Collator(undefined, { numeric: true });
