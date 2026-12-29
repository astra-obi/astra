// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppContext } from "@astra-obi/client/app-context";
import type { System } from "@astra-obi/shared/model";
import { systemParts, Systems } from "@astra-obi/shared/systems";
import { modelSystem } from "./system-group.ts";

//////////////////////////////////////////////////////////////////////////
// equipUrl
//////////////////////////////////////////////////////////////////////////

/**
 * Return the URL of the page of `id` in the app of `cx`: an
 * asset's, by its id; a plant's or the outside air's, by its
 * `DerivedSystem.id`, such as "plant:a.34" or "air:a.32"; or
 * else a group's in the equipment tree, by its id there, such as
 * "air", as `groupSlug` writes it. A system with a head has no
 * page of its own, so use its head's id.
 */
export function equipUrl(cx: AppContext, id: string): string {
  if (id.startsWith(PLANT)) return cx.pageUrl("plant", id.slice(PLANT.length));
  if (id.startsWith(OUTSIDE_AIR)) return cx.pageUrl("air", id.slice(OUTSIDE_AIR.length));
  if (cx.proj().asset(id) !== undefined) return cx.pageUrl(id);
  return cx.pageUrl("group", groupSlug(id));
}

/**
 * Return the URL of the page for `system` of the model: that of
 * the plant or outside air that stands for it, or else of its
 * head, or the first asset in it.
 */
export function systemUrl(cx: AppContext, system: System): string {
  const proj = cx.proj();
  const group = Systems.of(proj).all().find((g) => g.head === undefined && modelSystem(proj, g) === system);
  const { head } = systemParts(proj, system);
  return equipUrl(cx, group?.id ?? head?.id ?? system.assetIds[0] ?? "");
}

/**
 * Return group id `id` as it is written in its page's URL:
 * "air", or "air-a.32" for "air:a.32".
 */
export function groupSlug(id: string): string {
  return id.replaceAll(":", "-");
}

/** Start of the id of a plant. */
export const PLANT = "plant:";

/** Start of the id of a system of air, such as outside air. */
export const OUTSIDE_AIR = "air:";
