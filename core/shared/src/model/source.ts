// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import type { Entity } from "./entity.ts";

//////////////////////////////////////////////////////////////////////////
// Source
//////////////////////////////////////////////////////////////////////////

/**
 * Source models a data source for live and trend data.
 * For sources, the `type` indicates the protocol used
 * for this source, eg: `"bacnet"`.
 */
export interface Source extends Entity {
  /** Protocol specific network address, eg: "10.0.0.110:47808". */
  addr: string;

  /** Whether its points are read. */
  enabled: boolean;

  /** True if source is bound and reading data. */
  bound: boolean;

  /** Source map for this source, or `undefined` if unbound. */
  sourceMapId?: string;

  /** Asset this source belongs to, or `undefined` for none. */
  parentAssetId?: string;
}
