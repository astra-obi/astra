// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra type defs: the entity types and props Novant defines, as plain data.
// They are the same for every project, so they are not part of a Proj: the
// server reads them from the dx, and the browser gets them as JSON.
//

/**
 * The entity types and props Novant defines, each in Novant's order. Zones
 * have types but no props; sources have neither.
 */
export interface TypeDefs {
  /** Types of zone, such as "hvac". */
  zoneTypes: TypeDef[];

  /** Types of space, such as "room". */
  spaceTypes: TypeDef[];

  /** Props a space can have. */
  spaceProps: PropDef[];

  /** Types of system, such as "air". */
  systemTypes: TypeDef[];

  /** Props a system can have, such as "fluid_loop". */
  systemProps: PropDef[];

  /** Types of asset, such as "mech.vav". */
  assetTypes: TypeDef[];

  /** Props an asset can have, such as "manufacturer". */
  assetProps: PropDef[];
}

/** An entity type, such as "mech.vav". */
export interface TypeDef {
  /** Entity type id (ex: "mech.vav"). */
  id: string;
  /** Display name for type (ex: "Variable Air Volume Unit"). */
  name: string;
  /** Description of type. */
  desc: string;
}

/** A prop: what a key of an entity's `props` means, and how to show it. */
export interface PropDef {
  /** Id for prop (ex: "installation_cost"). */
  id: string;
  /** Display name for prop (ex: "Installation Cost"). */
  name: string;
  /**
   * Value type for prop;
   *  - text
   *  - number
   *  - quantity
   *  - date
   *  - currency
   *  - duration
   */
  type: string;
  /** Description of prop. */
  desc: string;
  /** Optional value options, when they are a fixed set. */
  values?: string[];
}
