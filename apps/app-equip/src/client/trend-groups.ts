// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point } from "@astra-obi/shared/model";

//////////////////////////////////////////////////////////////////////////
// trendGroups
//////////////////////////////////////////////////////////////////////////

/**
 * Return the number points of `points` in groups to chart, each
 * of one unit, so each chart has a single axis: the units in
 * the order they come, at most `maxSeries` points a group, and
 * at most `maxGroups` groups. A unit with more points than fit
 * one group gets more, numbered after the first, as
 * "Temperature (2)".
 */
export function trendGroups(points: readonly Point[], maxSeries: number, maxGroups: number): TrendGroup[] {
  const byUnit = Map.groupBy(points.filter((p) => p.kind === "num"), (p) => p.unit ?? "");
  return [...byUnit].flatMap(([unit, ps]) => {
    const title = unitTitle(unit);
    return Array.from({ length: Math.ceil(ps.length / maxSeries) }, (_, i) => ({
      title: i === 0 ? title : `${title} (${i + 1})`,
      points: ps.slice(i * maxSeries, (i + 1) * maxSeries),
    }));
  }).slice(0, maxGroups);
}

/**
 * Return a heading for values in `unit`: "Temperature" for "°C".
 * A unit we don't know is its own heading, and no unit is
 * "Values".
 */
export function unitTitle(unit: string): string {
  const u = unit.trim();
  return UNIT_TITLES.find(([re]) => re.test(u))?.[1] ?? (u === "" ? "Values" : u);
}

//////////////////////////////////////////////////////////////////////////
// Types
//////////////////////////////////////////////////////////////////////////

/** Points to chart together, all of one unit. */
export interface TrendGroup {
  /** Heading of their chart: "Temperature". */
  title: string;

  /** The points, in the order they came. */
  points: Point[];
}

//////////////////////////////////////////////////////////////////////////
// Tables
//////////////////////////////////////////////////////////////////////////

/** Headings of the units we know, by a pattern of the unit. */
const UNIT_TITLES: readonly [RegExp, string][] = [
  [/^(°|deg\.?\s*)[CF]$/i, "Temperature"],
  [/^(l\/s|cfm|m³\/h|m3\/h)$/i, "Airflow"],
  [/^%$/, "Positions"],
  [/^%\s*rh$/i, "Humidity"],
  [/^ppm$/i, "CO₂"],
  [/^(pa|kpa|in\.?\s*wc|iwc|psi)$/i, "Pressure"],
  [/^kw$/i, "Power"],
  [/^kwh$/i, "Energy"],
];
