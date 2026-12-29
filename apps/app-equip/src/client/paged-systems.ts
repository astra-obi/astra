// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, System } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { systemParts } from "@astra-obi/shared/systems";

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
