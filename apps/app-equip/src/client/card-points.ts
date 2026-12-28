// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point } from "@astra-obi/shared/model";
import { schematicPoints } from "./schematic-points.ts";

//////////////////////////////////////////////////////////////////////////
// cardPoints
//////////////////////////////////////////////////////////////////////////

/**
 * Return the points of an asset of Novant type `assetType` that
 * its card on a group's page shows, out of all its `points`:
 * the one that says whether it runs, if it has one, and the
 * first `max` others its schematic would show, as
 * `schematicPoints` picks them.
 *
 * Its run status is the first that is on or off of its run
 * sensor, its run command, then its enable sensor and command,
 * each of any equipment, such as "pump_run_sensor".
 */
export function cardPoints(assetType: string, points: readonly Point[], max = MAX_VALS): CardPoints {
  const shown = schematicPoints(assetType, points);
  const run = RUN.map((re) => shown.find((p) => p.kind !== "num" && re.test(p.type)))
    .find((p) => p !== undefined);
  return { ...run === undefined ? {} : { run }, vals: shown.filter((p) => p !== run).slice(0, max) };
}

/** The points of an asset's card. */
export interface CardPoints {
  /** The point that says whether it runs, if any. */
  run?: Point;

  /** The values it shows, in order. */
  vals: Point[];
}

/** Most values on a card. */
const MAX_VALS = 3;

/** Point types that say whether equipment runs, best first. */
const RUN = [/(^|_)run_sensor$/, /(^|_)run_cmd$/, /(^|_)enable_sensor$/, /(^|_)enable_cmd$/];
