// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// Finding
//////////////////////////////////////////////////////////////////////////

/**
 * A finding: what an inspector found worth fixing, for one of
 * its rules over one month, such as "Simultaneous heating and
 * cooling" on AHU-1 in November. The same problem carrying on
 * into December is December's finding for the same rule. What
 * it cost ranks it; it has no severity.
 */
export interface Finding {
  /** Id of the finding, eg: `"f.12"`. */
  id: string;

  /** Inspector that reported it, eg: `"skyspark"`. */
  inspector: string;

  /** The inspector's rule it is for, eg: `"heat_cool"`. */
  rule: string;

  /** Month, in the project's time zone, eg: `"2026-11"`. */
  month: string;

  /** Title, eg: `"Simultaneous heating and cooling"`. */
  title: string;

  /** What was found, in basic Markdown, if reported. */
  details?: string;

  /** What to do about it, in basic Markdown, if reported. */
  recommendation?: string;

  /** Zones it is about. */
  zoneIds: string[];

  /** Spaces it is about. */
  spaceIds: string[];

  /** Assets it is about. */
  assetIds: string[];

  /** Sources it is about. */
  sourceIds: string[];

  /**
   * Minutes it was active in the month, summed across what it
   * is about, if reported.
   */
  minutes?: number;

  /**
   * What it cost that need not have, in whole units of the
   * project's currency, such as dollars, if reported.
   */
  avoidableCost?: number;
}
