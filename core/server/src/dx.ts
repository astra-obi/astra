// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Data infrastructure layer
//

import type { Asset, Point, PointVal, Source, SourceMap, Space, Zone } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { TypeDefs } from "@astra-obi/shared/type-defs";

/** A project's metadata: the part of Proj from /v1/project. */
export type ProjMeta = Pick<Proj, "id" | "name" | "area" | "city" | "tz" | "currency">;

/**
 * Base class for a dx. Each dx (dx-novant, ...) implements the reads from its
 * source; the proj and the type defs are built from those reads here, once for
 * every dx.
 */
export abstract class Dx {
  /** Return the project's metadata. */
  abstract projMeta(): Promise<ProjMeta>;

  /** Return the project's zones. */
  abstract zones(): Promise<Zone[]>;

  /** Return the project's spaces. */
  abstract spaces(): Promise<Space[]>;

  /** Return the project's assets. */
  abstract assets(): Promise<Asset[]>;

  /** Return the project's sources. */
  abstract sources(): Promise<Source[]>;

  /** Return the project's source maps, with their points. */
  abstract sourceMaps(): Promise<SourceMap[]>;

  /** Return the points of source `sourceId`. */
  abstract points(sourceId: string): Promise<Point[]>;

  /** Return the current values of the points of source `sourceId`. */
  abstract values(sourceId: string): Promise<PointVal[]>;

  /** Return the entity types and props: the same for every project. */
  abstract typeDefs(): Promise<TypeDefs>;

  /** Return the project, as Astra models it, read from this dx. */
  async proj(): Promise<Proj> {
    const [meta, zones, spaces, assets, sources, sourceMaps] = await Promise.all([
      this.projMeta(),
      this.zones(),
      this.spaces(),
      this.assets(),
      this.sources(),
      this.sourceMaps(),
    ]);
    return { ...meta, zones, spaces, assets, sources, sourceMaps };
  }
}
