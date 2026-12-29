// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, System } from "../model.ts";
import type { Proj } from "../proj.ts";
import { assetsOf, feedersOf, isAway } from "./system-parts.ts";

//////////////////////////////////////////////////////////////////////////
// Outside air
//////////////////////////////////////////////////////////////////////////

/** Return true if `system` brings in outside air. */
export function isOutsideAir(system: System): boolean {
  return system.type === "air" && system.props.air_stream === "outside";
}

/**
 * Return the outside air system `asset` is in; undefined if it
 * is in none.
 */
export function outsideAirOf(proj: Proj, asset: Asset): System | undefined {
  return asset.parentSystemIds.flatMap((id) => proj.system(id) ?? []).find(isOutsideAir);
}

/**
 * Return the assets outside air goes through on its way to
 * `asset`, such as an AHU, in that order: an outside air fan
 * then a heat wheel, say; empty if no outside air feeds it. It
 * follows the outside air up from `asset`, by each asset's first
 * feed that brings it some, so a relief fan, which takes air the
 * other way, is never in it.
 */
export function outsideAirTo(proj: Proj, asset: Asset): Asset[] {
  const chain: Asset[] = [];
  for (let a = airFeed(proj, asset); a !== undefined && !chain.includes(a); a = airFeed(proj, a)) {
    chain.unshift(a);
  }
  return chain;
}

/**
 * Return the assets outside air goes through in `system`, in
 * that order, ending with the last by what feeds what.
 */
export function outsideAirIn(proj: Proj, system: System): Asset[] {
  const last = lastOf(proj, system);
  return last === undefined ? [] : [...outsideAirTo(proj, last), last];
}

/**
 * Return what brings the building's air back to `asset`, as a
 * return main does to an AHU or a heat wheel's other side: the
 * first that feeds it whose `air_stream` is "return"; undefined
 * if none does.
 */
export function returnAirTo(proj: Proj, asset: Asset): Asset | undefined {
  return feedersOf(proj, asset).find((a) => a.props.air_stream === "return");
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return the first asset that feeds `asset` outside air, or else
 * the last asset of the first outside air system that feeds it
 * as a whole; undefined if none does.
 */
function airFeed(proj: Proj, asset: Asset): Asset | undefined {
  return feedersOf(proj, asset).find((f) => !isAway(f) && outsideAirOf(proj, f) !== undefined)
    ?? asset.fedBySystemIds.flatMap((id) => proj.system(id) ?? []).filter(isOutsideAir)
      .flatMap((s) => lastOf(proj, s) ?? [])[0];
}

/**
 * Return the asset outside air leaves `system` by: the first by
 * name that brings it in and feeds no other that does.
 */
function lastOf(proj: Proj, system: System): Asset | undefined {
  const own = assetsOf(proj, system).filter((a) => !isAway(a));
  return own.find((a) => !own.some((b) => b.fedByAssetIds.includes(a.id)));
}
