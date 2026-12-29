// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, System } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";

//////////////////////////////////////////////////////////////////////////
// assetTypeName
//////////////////////////////////////////////////////////////////////////

/** Return the name of `asset`'s type: "Air Handling Unit". */
export function assetTypeName(cx: AppContext, asset: Asset): string {
  return cx.typeDefs().assetTypes.find((t) => t.id === asset.type)?.name ?? (asset.type || "Other");
}

//////////////////////////////////////////////////////////////////////////
// systemTypeName
//////////////////////////////////////////////////////////////////////////

/** Return the name of `system`'s type: "Water System". */
export function systemTypeName(cx: AppContext, system: System): string {
  const type = cx.typeDefs().systemTypes.find((t) => t.id === system.type);
  return type === undefined || type.id === "generic" ? "System" : `${type.name} System`;
}
