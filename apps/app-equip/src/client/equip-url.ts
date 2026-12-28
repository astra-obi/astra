// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppContext } from "@astra-obi/client/app-context";

//////////////////////////////////////////////////////////////////////////
// equipUrl
//////////////////////////////////////////////////////////////////////////

/**
 * Return the URL of the page of `id` in the app of `cx`: an
 * asset's, by its id, or a plant's, by the id `Plant` gives it,
 * such as "plant:a.34".
 */
export function equipUrl(cx: AppContext, id: string): string {
  return id.startsWith(PLANT) ? cx.pageUrl("plant", id.slice(PLANT.length)) : cx.pageUrl(id);
}

/** Start of the id of a plant. */
export const PLANT = "plant:";
