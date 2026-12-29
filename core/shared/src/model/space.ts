// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Space
//

import type { Entity } from "./entity.ts";
import type { Props } from "./props.ts";

/**
 * A space: part of the physical layout, such as a building,
 * floor, or room.
 */
export interface Space extends Entity {
  /** The space this one is inside, if any: a room's floor. */
  parentSpaceId?: string;

  /** The zones this space belongs to. */
  parentZoneIds: string[];

  /** The assets located in this space. */
  containsAssetIds: string[];

  /** The assets serving this space. */
  fedByAssetIds: string[];

  /** The systems serving this space as a whole. */
  fedBySystemIds: string[];

  /** The props set on this space. */
  props: Props;
}
