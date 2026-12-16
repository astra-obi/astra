// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import type { Entity } from "./entity.ts";
import type { Props } from "./props.ts";

//////////////////////////////////////////////////////////////////////////
// Asset
//////////////////////////////////////////////////////////////////////////

/**
 * An asset: a piece of equipment, such as an AHU, VAV, or meter.
 */
export interface Asset extends Entity {
  /** Space where this asset is located in, or `undefined` if unknown. */
  parentSpaceId?: string;

  /** Zones this asset belongs to. */
  parentZoneIds: string[];

  /** Upstream assets that feed this asset, such as an AHU for a VAV. */
  fedByAssetIds: string[];

  /** Sources providing live data to this asset. */
  sourceIds: string[];

  /** Properties configured for this asset. */
  props: Props;
}
