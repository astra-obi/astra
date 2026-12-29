// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, System } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { systemParts } from "@astra-obi/shared/systems";

//////////////////////////////////////////////////////////////////////////
// projSystems
//////////////////////////////////////////////////////////////////////////

/**
 * Return the systems of `proj` in the order the app lists them:
 * outside air, then the other systems of air, then exhaust air,
 * then every other, each by name. One with nothing to list, as
 * `systemPieces` says, is left out.
 */
export function projSystems(proj: Proj): System[] {
  const rank = (s: System) => s.type !== "air" ? 3 : isOutsideAir(s) ? 0 : s.props.air_stream === "exhaust" ? 2 : 1;
  return proj.systems().filter((s) => systemPieces(proj, s).length > 0).toArray()
    .sort((a, b) => rank(a) - rank(b) || byName(a, b));
}

//////////////////////////////////////////////////////////////////////////
// systemPieces
//////////////////////////////////////////////////////////////////////////

/**
 * Return the equipment in `system`, in the order to list it: its
 * head; or what makes its water, then its pumps; or for outside
 * air, what it goes through, in that order, then what takes air
 * the other way, such as a relief fan. The rest is by name. What
 * `isListed` says isn't listed is left out.
 */
export function systemPieces(proj: Proj, system: System): Asset[] {
  const own = system.assetIds.flatMap((id) => proj.asset(id) ?? []).filter(isListed).sort(byName);
  const { head, makers, pumps } = systemParts(proj, system);
  const first = isOutsideAir(system) ? inFlowOrder(own)
    : [...head === undefined ? [] : [head], ...makers, ...pumps].filter(isListed);
  return [...first, ...own.filter((a) => !first.includes(a))];
}

//////////////////////////////////////////////////////////////////////////
// pagedSystems
//////////////////////////////////////////////////////////////////////////

/**
 * Return the systems `asset` is in that have a page of their
 * own. One with a head, such as an AHU's, has none, as its
 * head's page stands for it.
 */
export function pagedSystems(proj: Proj, asset: Asset): System[] {
  return asset.parentSystemIds.flatMap((id) => proj.system(id) ?? [])
    .filter((s) => systemParts(proj, s).head === undefined);
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Return true if `system` brings in outside air. */
export function isOutsideAir(system: System): boolean {
  return system.type === "air" && system.props.air_stream === "outside";
}

/**
 * Return true if `asset` is listed: anything but a duct with no
 * points, such as a return main, which is in the model only to
 * say where air goes, and is nothing to service.
 */
export function isListed(asset: Asset): boolean {
  return asset.type !== "mech.duct" || asset.sourceIds.length > 0;
}

/**
 * Return true if `asset` takes air away from what it feeds, or
 * only back to it, as a relief fan or a return fan does.
 */
export function isAway(asset: Asset): boolean {
  return ["return", "relief", "exhaust"].includes(asset.props.air_stream ?? "");
}

/** Compare two of anything by name, "VAV-2" before "VAV-10". */
export function byName(a: { name: string }, b: { name: string }): number {
  return collator.compare(a.name, b.name);
}

/**
 * Return `assets` in the order air goes through them: each after
 * all of them that feed it, and those that take air away last.
 */
function inFlowOrder(assets: readonly Asset[]): Asset[] {
  const left = [...assets.filter((a) => !isAway(a)), ...assets.filter(isAway)];
  const ordered: Asset[] = [];
  while (left.length > 0) {
    // in a loop of what feeds what, start with the first
    const next = left.findIndex((a) => !left.some((b) => b !== a && a.fedByAssetIds.includes(b.id)));
    ordered.push(...left.splice(Math.max(next, 0), 1));
  }
  return ordered;
}

const collator = new Intl.Collator(undefined, { numeric: true });
