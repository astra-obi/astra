// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Asset
//

import type { Entity } from "./entity.ts";
import type { Props } from "./props.ts";

/**
 * An asset: a piece of equipment, such as an AHU, VAV, or meter.
 */
export interface Asset extends Entity {
  /** The space this asset is located in, if known. */
  parentSpaceId?: string;

  /** The zones this asset belongs to. */
  parentZoneIds: string[];

  /** The assets upstream of this one: a VAV's AHU. */
  fedByAssetIds: string[];

  /** The sources providing this asset's points. */
  sourceIds: string[];

  /** The props set on this asset. */
  props: Props;
}
