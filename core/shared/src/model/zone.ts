// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Zone
//

import type { Entity } from "./entity.ts";

/**
 * A zone: an operational grouping, such as HVAC or lighting.
 * Says how a space is controlled.
 */
export interface Zone extends Entity {
  /** The zone this one is inside, if any. */
  parentZoneId?: string;

  /** The spaces this zone serves. */
  feedsSpaceIds: string[];

  /** The assets serving this zone. */
  fedByAssetIds: string[];
}
