// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { System } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";

//////////////////////////////////////////////////////////////////////////
// systemTypeName
//////////////////////////////////////////////////////////////////////////

/** Return the name of the type of `system`: "Water System". */
export function systemTypeName(cx: AppContext, system: System): string {
  const type = cx.typeDefs().systemTypes.find((t) => t.id === system.type);
  return type === undefined || type.id === "generic" ? "System" : `${type.name} System`;
}
