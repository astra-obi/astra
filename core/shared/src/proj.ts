// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra proj: a Novant project as Astra models it, as plain data. The server
// builds it from the dx; the browser gets it as JSON.
//
// The block model's fields use Novant's names, in camelCase: parent_space_id
// is parentSpaceId. Every id is Novant's scoped id: "z.1", "sp.1", "a.1", "s.1".
//

/** A Novant project, as Astra models it. */
export interface Proj {
  // from /v1/project
  id: number;
  name: string;
  /** Undefined if the project has none set. */
  area?: number;
  city: string;
  tz: string;

  // the block model
  zones: Zone[];
  spaces: Space[];
  assets: Asset[];
  sources: Source[];
}

/** A zone: an operational grouping, such as HVAC or lighting. */
export interface Zone {
  id: string;
  name: string;
  type: string;
  parentZoneId?: string;
  feedsSpaceIds: string[];
  fedByAssetIds: string[];
}

/** A space: part of the physical layout, such as a building, floor, or room. */
export interface Space {
  id: string;
  name: string;
  type: string;
  parentSpaceId?: string;
  parentZoneIds: string[];
  containsAssetIds: string[];
  fedByAssetIds: string[];
}

/** An asset: a piece of equipment, such as an AHU, VAV, or meter. */
export interface Asset {
  id: string;
  name: string;
  type: string;
  parentSpaceId?: string;
  parentZoneIds: string[];
  fedByAssetIds: string[];
  sourceIds: string[];
}

/** A source: a device or service providing points. */
export interface Source {
  id: string;
  name: string;
  type: string;
  addr: string;
  enabled: boolean;
  parentAssetId?: string;
}
