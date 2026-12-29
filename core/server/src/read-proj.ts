// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// readProj: the project, as Astra models it, from a dx's reads.
// Astra builds the model, not the dx, so each dx only reads.
//

import type { ProjMeta } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import type { Dx } from "./dx.ts";

/**
 * Return the project, read from `dx`: its metadata, unless
 * given as `meta`, then its block model, read at once, as a
 * `Proj`. The metadata comes first, so its version is never
 * newer than the block model. Each call reads them again.
 */
export async function readProj(dx: Dx, meta?: ProjMeta): Promise<Proj> {
  meta ??= await dx.projMeta();
  const [zones, spaces, systems, assets, sources, sourceMaps] = await Promise.all([
    dx.zones(),
    dx.spaces(),
    dx.systems(),
    dx.assets(),
    dx.sources(),
    dx.sourceMaps(),
  ]);
  return new Proj({ meta, zones, spaces, systems, assets, sources, sourceMaps });
}
