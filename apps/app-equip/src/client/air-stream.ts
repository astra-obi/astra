// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";

//////////////////////////////////////////////////////////////////////////
// isExhaust
//////////////////////////////////////////////////////////////////////////

/**
 * Return true if `asset` takes air out of the building for a
 * local load: a fan whose `air_stream` is "exhaust", or a
 * kitchen or fume hood. A relief fan is not, as it balances the
 * outside air an air handler takes in.
 */
export function isExhaust(asset: Asset): boolean {
  return HOOD_TYPES.includes(asset.type) || (asset.type === "mech.fan" && asset.props.air_stream === "exhaust");
}

/** Types of asset that are exhaust whatever their props. */
const HOOD_TYPES: readonly string[] = ["mech.kitchen_hood", "mech.fume_hood"];

//////////////////////////////////////////////////////////////////////////
// isReturn
//////////////////////////////////////////////////////////////////////////

/**
 * Return true if the air `asset` moves is the building's own, on
 * its way back to what conditions it, as a return fan's is: its
 * `air_stream` is "return".
 */
export function isReturn(asset: Asset): boolean {
  return asset.props.air_stream === "return";
}
