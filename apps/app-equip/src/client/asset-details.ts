// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { PropDef } from "@astra-obi/shared/type-defs";
import { formatProp } from "@astra-obi/client/format-prop";

//////////////////////////////////////////////////////////////////////////
// AssetDetail
//////////////////////////////////////////////////////////////////////////

/** One thing known about an asset: where it is, or a prop. */
export interface AssetDetail {
  /** Id of its prop, or "location" for the space it is in. */
  id: string;

  /** Name to show, in sentence case: "Serial number". */
  name: string;

  /** Value to show: "Aug 15, 2019". */
  val: string;
}

/**
 * Return what is known about `asset`: the space it is in, then
 * each of its props that is set, in the order of `defs`, then
 * any that `defs` doesn't have, by id, as they are.
 */
export function assetDetails(proj: Proj, defs: readonly PropDef[], asset: Asset): AssetDetail[] {
  const space = asset.parentSpaceId === undefined ? undefined : proj.space(asset.parentSpaceId);
  const ids = Object.keys(asset.props).filter((id) => asset.props[id].trim() !== "");
  return [
    ...space === undefined ? [] : [{ id: "location", name: "Location", val: space.name }],
    ...defs.filter((d) => ids.includes(d.id))
      .map((d) => ({ id: d.id, name: sentenceCase(d.name), val: formatProp(d, asset.props[d.id], proj) })),
    ...ids.filter((id) => !defs.some((d) => d.id === id))
      .map((id) => ({ id, name: id, val: asset.props[id] })),
  ];
}

/**
 * Return `name` in sentence case: "Variable air volume unit". A
 * word in capitals, such as "VAV", stays so.
 */
export function sentenceCase(name: string): string {
  return name.replace(/ ([A-Z][a-z]+)\b/g, (_, word: string) => ` ${word.toLowerCase()}`);
}
