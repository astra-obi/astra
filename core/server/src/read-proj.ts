// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// readProj: the project, as Astra models it, from a dx's reads.
// Astra builds the model, not the dx, so each dx only reads.
//

import { Proj } from "@astra-obi/shared/proj";
import type { Dx } from "./dx.ts";

/**
 * Return the project, read from `dx`: its metadata and block
 * model, read at once, as a `Proj`. Each call reads them again.
 */
export async function readProj(dx: Dx): Promise<Proj> {
  const [meta, zones, spaces, assets, sources, sourceMaps] = await Promise.all([
    dx.projMeta(),
    dx.zones(),
    dx.spaces(),
    dx.assets(),
    dx.sources(),
    dx.sourceMaps(),
  ]);
  return new Proj({ ...meta, zones, spaces, assets, sources, sourceMaps });
}
