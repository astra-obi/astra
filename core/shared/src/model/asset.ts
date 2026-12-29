// Copyright (c) Novant, LLC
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

  /**
   * Systems this asset belongs to: usually one, or none if it
   * isn't in a system.
   */
  parentSystemIds: string[];

  /** Upstream assets that feed this asset, such as an AHU for a VAV. */
  fedByAssetIds: string[];

  /**
   * Systems that feed this asset as a whole, such as the hot
   * water for a VAV's reheat. An asset can be fed by a system it
   * belongs to, as a unit heater is by its hot water.
   */
  fedBySystemIds: string[];

  /** Sources providing live data to this asset. */
  sourceIds: string[];

  /** Properties configured for this asset. */
  props: Props;
}
