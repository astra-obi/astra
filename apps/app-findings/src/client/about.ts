// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Finding } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";

//////////////////////////////////////////////////////////////////////////
// About
//////////////////////////////////////////////////////////////////////////

/**
 * What some findings are about, by kind, each named from the
 * model.
 */
export interface About {
  /** Names of the equipment. */
  assets: string[];

  /** Names of the spaces. */
  spaces: string[];

  /** Names of the zones. */
  zones: string[];

  /** Names of the sources. */
  sources: string[];
}

/**
 * Return what `findings` are about, from `proj`, newest finding
 * first, each named once; an id the project has not got is left
 * out.
 */
export function about(proj: Proj, findings: readonly Finding[]): About {
  const newest = findings.toSorted((a, b) => b.month.localeCompare(a.month));
  const names = (ids: (f: Finding) => string[], name: (id: string) => string | undefined) =>
    [...new Set(newest.flatMap(ids))].flatMap((id) => name(id) ?? []);
  return {
    assets:  names((f) => f.assetIds, (id) => proj.asset(id)?.name),
    spaces:  names((f) => f.spaceIds, (id) => proj.space(id)?.name),
    zones:   names((f) => f.zoneIds, (id) => proj.zone(id)?.name),
    sources: names((f) => f.sourceIds, (id) => proj.source(id)?.name),
  };
}

/**
 * Return where findings are, from what they are about: the
 * first `shown` names, then how many more. Equipment stands for
 * where they are; spaces, zones, or sources only if there is
 * none.
 *
 *     where(a, 1)   // { names: ["VAV-2-07"], more: 11 }
 */
export function where(a: About, shown = 3): { names: string[]; more: number } {
  const all = [a.assets, a.spaces, a.zones, a.sources].find((list) => list.length > 0) ?? [];
  return { names: all.slice(0, shown), more: Math.max(0, all.length - shown) };
}
