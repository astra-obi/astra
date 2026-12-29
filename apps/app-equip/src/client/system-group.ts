// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { type DerivedSystem, Systems } from "@astra-obi/shared/systems";

//////////////////////////////////////////////////////////////////////////
// systemGroup
//////////////////////////////////////////////////////////////////////////

/**
 * Return the plant or outside air `asset` is in, which has a
 * page of its own and a group in the equipment tree; undefined
 * if it is in neither. A system with a head, such as an AHU's,
 * has neither, as its head's page and item stand for it.
 */
export function systemGroup(proj: Proj, asset: Asset): DerivedSystem | undefined {
  const system = Systems.of(proj).systemOf(asset);
  return system?.head === undefined ? system : undefined;
}

/**
 * Return the outside air of `proj`: each system of air with no
 * head, by name.
 */
export function outsideAir(proj: Proj): DerivedSystem[] {
  return Systems.of(proj).all().filter((s) => s.kind === "air" && s.head === undefined);
}
