// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// Entity
//////////////////////////////////////////////////////////////////////////

/**
 * Entity is the base class for block model objects in a project.
 */
export interface Entity {
  /** Entity id which is unique within the parent project. */
  id: string;

  /** Display name of entity. */
  name: string;

  /** Type id for this entity. */
  type: string;
}

//////////////////////////////////////////////////////////////////////////
// EntityList
//////////////////////////////////////////////////////////////////////////

/**
 * Allowed entity kinds.
 */
export type EntityList = "zones" | "spaces" | "systems" | "assets" | "sources";
