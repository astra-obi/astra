// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppContext } from "@astra-obi/client/app-context";
import { systemParts } from "@astra-obi/shared/systems";

//////////////////////////////////////////////////////////////////////////
// equipUrl
//////////////////////////////////////////////////////////////////////////

/**
 * Return the URL of the page of `id` in the app of `cx`: an
 * asset's, such as "a.3"; a system's, such as "sys.6", which is
 * its head's page if it has a head; or else that of a group in
 * the equipment tree, by its id there, such as "air".
 */
export function equipUrl(cx: AppContext, id: string): string {
  const proj = cx.proj();
  const system = proj.system(id);
  if (system !== undefined) {
    const { head } = systemParts(proj, system);
    return head === undefined ? cx.pageUrl("system", id) : cx.pageUrl(head.id);
  }
  return proj.asset(id) === undefined ? cx.pageUrl("group", id) : cx.pageUrl(id);
}
