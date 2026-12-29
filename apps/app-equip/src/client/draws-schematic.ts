// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { equipKind } from "@astra-obi/shared/equip-kind";
import type { Asset } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { isOutsideAir } from "@astra-obi/shared/systems";
import { pagedSystems } from "./paged-systems.ts";

//////////////////////////////////////////////////////////////////////////
// drawsSchematic
//////////////////////////////////////////////////////////////////////////

/**
 * Return true if the page of `asset` shows its schematic. An
 * asset in a system of water doesn't, as the system's page draws
 * it whole, unless it is of the kind "Air", such as a fan coil,
 * which its water only serves; nor does one in outside air, as
 * each air handler it feeds draws it at its inlet; nor does an
 * asset of a kind with no flow to draw, such as a sensor or a
 * meter. Their pages show their values instead.
 */
export function drawsSchematic(proj: Proj, asset: Asset): boolean {
  const kind = equipKind(asset.type).label;
  const drawn = pagedSystems(proj, asset).some((s) => isOutsideAir(s) || s.type === "water" && kind !== "Air");
  return !drawn && !UNDRAWN_KINDS.includes(kind);
}

/** Kinds, as `equipKind` names them, with no flow to draw. */
const UNDRAWN_KINDS: readonly string[] = [
  "Sensors", "Meters", "Controls", "Electrical", "Lighting", "Fire", "Security",
];
