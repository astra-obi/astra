// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Data infrastructure layer
//

import type { Proj } from "@astra-obi/shared/proj";

/** A project's metadata: the part of Proj from /v1/project. */
export type ProjMeta = Pick<Proj, "id" | "name" | "area" | "city" | "tz">;

/**
 * Base class for a dx. Each dx (dx-novant, ...) implements the reads from its
 * source; the proj is built from those reads here, once for every dx.
 */
export abstract class Dx {
  /** The project's metadata. */
  abstract projMeta(): Promise<ProjMeta>;

  /** The project, as Astra models it, read from this dx. */
  async proj(): Promise<Proj> {
    return { ...(await this.projMeta()) };
  }
}
