// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point, System } from "../model.ts";
import type { Proj } from "../proj.ts";
import { byName } from "../by-name.ts";

//////////////////////////////////////////////////////////////////////////
// systemParts
//////////////////////////////////////////////////////////////////////////

/**
 * Return what `system` of `proj` is made of, and what it serves.
 *
 *     const { makers, pumps, serves } = systemParts(proj, system);
 */
export function systemParts(proj: Proj, system: System): SystemParts {
  const own = assetsOf(proj, system);
  const water = system.type === "water";
  const pumps = water ? own.filter(isPump) : [];
  const makers = water ? own.filter((a) => MAKER_TYPES.has(a.type) && !takesFrom(proj, system, a)) : [];

  // What brings its water about isn't served by it, and nor, for
  // outside or exhaust air, is any of its own equipment.
  const not = new Set((system.props.air_stream === undefined ? [...makers, ...pumps] : own).map((a) => a.id));
  const feeds = (a: Asset) => a.fedBySystemIds.includes(system.id)
    || feedersOf(proj, a).some((f) => !isAway(f) && carriedBy(proj, f).includes(system));
  const serves = proj.assets().filter((a) => !not.has(a.id) && feeds(a)).toArray().sort(byName);

  const head = headOf(proj, system, own);
  const first = isOutsideAir(system) ? inFlowOrder(own) : [...head === undefined ? [] : [head], ...makers, ...pumps];
  const assets = [...first, ...own.filter((a) => !first.includes(a))];
  return { assets, ...head === undefined ? {} : { head }, makers, pumps, serves };
}

/**
 * What a system is made of, by what each asset does in it, and
 * what it serves, each list by name but `assets`.
 */
export interface SystemParts {
  /**
   * All its equipment, in the order to list it: its head, or its
   * makers then its pumps, then the rest by name, such as a
   * meter. That of outside air is in the order air goes through
   * it, then what takes air away, such as a relief fan.
   */
  assets: Asset[];

  /**
   * For a system of air, what the rest of it hangs under, such
   * as its AHU: its only asset, or the only one that feeds
   * others and that none of them feeds. There is none if more
   * than one does, or for outside or exhaust air.
   */
  head?: Asset;

  /**
   * For a system of water, what makes its water, such as its
   * boilers: each that nothing else in it feeds. A heat
   * exchanger is one in the system it heats, but not in the one
   * it takes its heat from.
   */
  makers: Asset[];

  /** For a system of water, its pumps. */
  pumps: Asset[];

  /**
   * What the system feeds, or any asset in it does. An AHU's
   * VAVs are here, and so are a hot water system's own unit
   * heaters, but never its makers or pumps.
   */
  serves: Asset[];
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Return true if `system` brings in outside air. */
export function isOutsideAir(system: System): boolean {
  return system.type === "air" && system.props.air_stream === "outside";
}

/** Return the points of `asset`, from all its sources. */
export function pointsOf(proj: Proj, asset: Asset): Point[] {
  return asset.sourceIds.flatMap((id) => proj.points(id));
}

/** Return the assets in `system`, by name. */
export function assetsOf(proj: Proj, system: System): Asset[] {
  return system.assetIds.flatMap((id) => proj.asset(id) ?? []).sort(byName);
}

/** Return the assets that feed `asset`, in its own order. */
export function feedersOf(proj: Proj, asset: Asset): Asset[] {
  return asset.fedByAssetIds.flatMap((id) => proj.asset(id) ?? []);
}

/**
 * Return the systems whose air or water `asset` carries on to
 * what it feeds: those it is in. If it is in several, one it
 * only takes from is left out, as a heat exchanger carries on
 * the water of the loop it heats, not of the one heating it.
 */
export function carriedBy(proj: Proj, asset: Asset): System[] {
  const systems = asset.parentSystemIds.flatMap((id) => proj.system(id) ?? []);
  const gives = systems.filter((s) => isPump(asset) || !takesFrom(proj, s, asset));
  return gives.length === 0 ? systems : gives;
}

/**
 * Return true if `asset` moves its own air away from what it
 * feeds, or only back to it, as a relief fan or a return main
 * does, so what it feeds isn't served by it.
 */
export function isAway(asset: Asset): boolean {
  return ["return", "relief", "exhaust"].includes(asset.props.air_stream ?? "");
}

/**
 * Return true if `asset`, in `system`, is fed by it, or by
 * another asset in it.
 */
function takesFrom(proj: Proj, system: System, asset: Asset): boolean {
  return asset.fedBySystemIds.includes(system.id)
    || feedersOf(proj, asset).some((f) => f.parentSystemIds.includes(system.id));
}

/** Return the head of `system`, whose assets are `own`, if any. */
function headOf(proj: Proj, system: System, own: readonly Asset[]): Asset | undefined {
  if (system.type !== "air" || system.props.air_stream !== undefined) return undefined;
  if (own.length === 1) return own[0];
  // Fans and ducts for outside or return air may feed the head,
  // but the rest doesn't hang under them.
  const main = own.filter((a) => ["supply", undefined].includes(a.props.air_stream));
  const feeds = (f: Asset, a: Asset) => a.fedByAssetIds.includes(f.id);
  const tops = main.filter((a) => main.some((b) => feeds(a, b)) && !main.some((b) => feeds(b, a)));
  return tops.length === 1 ? tops[0] : undefined;
}

/**
 * Return `assets` in the order air goes through them: each after
 * all of them that feed it, and those that take air away last.
 */
function inFlowOrder(assets: readonly Asset[]): Asset[] {
  const ordered: Asset[] = [];
  for (const left of [assets.filter((a) => !isAway(a)), assets.filter(isAway)]) {
    while (left.length > 0) {
      // in a loop of what feeds what, start with the first
      const next = left.findIndex((a) => !left.some((b) => b !== a && a.fedByAssetIds.includes(b.id)));
      ordered.push(...left.splice(Math.max(next, 0), 1));
    }
  }
  return ordered;
}

/** Return true if `asset` is a pump. */
function isPump(asset: Asset): boolean {
  return asset.type === "mech.pump";
}

/** Types of asset that can make the water of a system. */
const MAKER_TYPES: ReadonlySet<string> = new Set([
  "mech.boiler", "mech.chiller", "mech.ct", "mech.dry_cooler", "mech.hx", "mech.water_heater",
]);
