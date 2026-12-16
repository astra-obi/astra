// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// Entity
//////////////////////////////////////////////////////////////////////////

/**
 * Entity is the base class for block model objects in a project.
 */
export interface Entity {
  /** Entity id which is unqiue within the parent project. */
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
export type EntityList = "zones" | "spaces" | "assets" | "sources";
