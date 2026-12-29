// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { byName } from "@astra-obi/shared/by-name";
import type { Asset, System } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { isOutsideAir, systemParts } from "@astra-obi/shared/systems";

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
 * Return the equipment in `system`, in the order `systemParts`
 * gives, but for what `isListed` says isn't listed.
 */
export function systemPieces(proj: Proj, system: System): Asset[] {
  return systemParts(proj, system).assets.filter(isListed);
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
// isListed
//////////////////////////////////////////////////////////////////////////

/**
 * Return true if `asset` is listed: anything but a duct with no
 * points, such as a return main, which is in the model only to
 * say where air goes, and is nothing to service.
 */
export function isListed(asset: Asset): boolean {
  return asset.type !== "mech.duct" || asset.sourceIds.length > 0;
}
