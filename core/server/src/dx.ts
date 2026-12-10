// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Data infrastructure layer
//

import type { Asset, Proj, Source, Space, TypeDefs, Zone } from "@astra-obi/shared/proj";

/** A project's metadata: the part of Proj from /v1/project. */
export type ProjMeta = Pick<Proj, "id" | "name" | "area" | "city" | "tz">;

/** A project's assets, and the currency of their "currency" props. */
export interface AssetList {
  currency: string;
  assets: Asset[];
}

/**
 * Base class for a dx. Each dx (dx-novant, ...) implements the reads from its
 * source; the proj is built from those reads here, once for every dx.
 */
export abstract class Dx {
  /** Return the project's metadata. */
  abstract projMeta(): Promise<ProjMeta>;

  /** Return the project's zones. */
  abstract zones(): Promise<Zone[]>;

  /** Return the project's spaces. */
  abstract spaces(): Promise<Space[]>;

  /** Return the project's assets, with the currency of their props. */
  abstract assets(): Promise<AssetList>;

  /** Return the project's sources. */
  abstract sources(): Promise<Source[]>;

  /** Return the zone types (zones have no props). */
  abstract typedefZones(): Promise<TypeDefs>;

  /** Return the space types and props. */
  abstract typedefSpaces(): Promise<TypeDefs>;

  /** Return the asset types and props. */
  abstract typedefAssets(): Promise<TypeDefs>;

  /** Return the project, as Astra models it, read from this dx. */
  async proj(): Promise<Proj> {
    const [meta, zones, spaces, assetList, sources, zoneDefs, spaceDefs, assetDefs] = await Promise.all([
      this.projMeta(),
      this.zones(),
      this.spaces(),
      this.assets(),
      this.sources(),
      this.typedefZones(),
      this.typedefSpaces(),
      this.typedefAssets(),
    ]);
    return {
      ...meta,
      zones,
      spaces,
      assets: assetList.assets,
      sources,
      typedefs: { zones: zoneDefs, spaces: spaceDefs, assets: assetDefs },
      currency: assetList.currency,
    };
  }
}
