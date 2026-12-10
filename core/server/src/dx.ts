// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Data infrastructure layer
//

import type { Asset, Proj, Source, Space, Zone } from "@astra-obi/shared/proj";

/** A project's metadata: the part of Proj from /v1/project. */
export type ProjMeta = Pick<Proj, "id" | "name" | "area" | "city" | "tz">;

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

  /** Return the project's assets. */
  abstract assets(): Promise<Asset[]>;

  /** Return the project's sources. */
  abstract sources(): Promise<Source[]>;

  /** Return the project, as Astra models it, read from this dx. */
  async proj(): Promise<Proj> {
    const [meta, zones, spaces, assets, sources] = await Promise.all([
      this.projMeta(),
      this.zones(),
      this.spaces(),
      this.assets(),
      this.sources(),
    ]);
    return { ...meta, zones, spaces, assets, sources };
  }
}
