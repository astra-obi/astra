// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra dx for Novant, on @novant/sdk
//

import { Dx, type ProjMeta } from "@astra-obi/server/dx";
import type { Secrets } from "@astra-obi/server/secrets";
import { NovantClient } from "@novant/sdk";

export interface NovantDxOptions {
  secrets: Secrets;
}

export class NovantDx extends Dx {
  readonly #client: NovantClient;

  constructor(opts: NovantDxOptions) {
    super();
    this.#client = new NovantClient({ apiKey: opts.secrets.require("NOVANT_API_KEY") });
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
