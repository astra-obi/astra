// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Entity } from "./entity.ts";
import type { Props } from "./props.ts";

//////////////////////////////////////////////////////////////////////////
// System
//////////////////////////////////////////////////////////////////////////

/**
 * A system: a group of assets that work together, such as a hot
 * water plant, or an AHU and its VAVs. A project has only the
 * systems set up for it in Novant, so it may have none.
 */
export interface System extends Entity {
  /**
   * The assets in this system, in no set order. An asset can be
   * in more than one, as a heat exchanger between two loops is.
   */
  assetIds: string[];

  /** The systems that feed this one, or any asset in it. */
  fedBySystemIds: string[];

  /** The systems this one feeds, or any asset in it does. */
  feedsSystemIds: string[];

  /** The spaces this system feeds, or any asset in it does. */
  feedsSpaceIds: string[];

  /**
   * The props set on this system, such as `fluid_loop` for the
   * water it carries.
   */
  props: Props;
}
