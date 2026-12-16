// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Entity, and its EntityList
//
// The block model is Novant's model of a building: zones,
// spaces, assets, and sources. Fields use Novant's names, in
// camelCase: parent_space_id is parentSpaceId.
//

//////////////////////////////////////////////////////////////////////////
// Entity
//////////////////////////////////////////////////////////////////////////

/**
 * A block model entity: the base of Zone, Space, Asset, and
 * Source.
 */
export interface Entity {
  /** Id: "z.1", "sp.1", "a.1", "s.1". */
  id: string;

  /** Display name. */
  name: string;

  /**
   * Type id: "mech.vav"; for a source, its protocol: "bacnet".
   */
  type: string;
}

//////////////////////////////////////////////////////////////////////////
// EntityList
//////////////////////////////////////////////////////////////////////////

/**
 * The kinds of entity, each named by its list: "zones" for Zone,
 * "spaces" for Space, "assets" for Asset, "sources" for Source.
 * A Proj lists each kind by the method of this name:
 * `proj.zones()`, `proj.spaces()`, ...
 */
export type EntityList = "zones" | "spaces" | "assets" | "sources";
