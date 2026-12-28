// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { Systems } from "@astra-obi/shared/systems";
import { equipKind } from "./equip-icon.ts";

//////////////////////////////////////////////////////////////////////////
// drawsSchematic
//////////////////////////////////////////////////////////////////////////

/**
 * Return true if the page of `asset` shows its schematic. An
 * asset in a plant doesn't, as its plant's page draws it with
 * the rest of the plant, and nor does an asset of a kind with
 * no flow to draw, such as a sensor or a meter: their pages
 * show their values instead.
 */
export function drawsSchematic(proj: Proj, asset: Asset): boolean {
  return Systems.of(proj).plantOf(asset) === undefined && !UNDRAWN_KINDS.includes(equipKind(asset.type).label);
}

/** Kinds, as `equipKind` names them, with no flow to draw. */
const UNDRAWN_KINDS: readonly string[] = [
  "Sensors", "Meters", "Controls", "Electrical", "Lighting", "Fire", "Security",
];
