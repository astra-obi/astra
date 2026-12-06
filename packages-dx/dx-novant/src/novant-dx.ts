// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra dx for Novant, on @novant/sdk
//

import type { Dx, ProjMeta } from "@astra-obi/server/dx";
import { NovantClient } from "@novant/sdk";

export interface NovantDxOptions {
  /** A Novant project API key ("ak_..."). */
  apiKey: string;
}

export class NovantDx implements Dx {
  readonly #client: NovantClient;

  constructor(opts: NovantDxOptions) {
    this.#client = new NovantClient({ apiKey: opts.apiKey });
  }

  async projMeta(): Promise<ProjMeta> {
    const p = await this.#client.project();
    return {
      id: p.proj_id,
      name: p.proj_name,
      area: p.area,
      city: p.city,
      tz: p.tz
    };
  }
}
