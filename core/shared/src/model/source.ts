// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Source
//

import type { Entity } from "./entity.ts";

/** A source: a device or service providing points. */
export interface Source extends Entity {
  /** Network address: "10.0.0.110:47808". */
  addr: string;

  /** Whether its points are read. */
  enabled: boolean;

  /**
   * Whether a source map gives it points; an unbound source has
   * none.
   */
  bound: boolean;

  /** The source map giving its points; undefined if unbound. */
  sourceMapId?: string;

  /** The asset this source belongs to, if any. */
  parentAssetId?: string;
}
