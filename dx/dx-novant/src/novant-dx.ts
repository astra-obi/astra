// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra dx for Novant, on @novant/sdk
//

import { Dx, type ProjMeta } from "@astra-obi/server/dx";
import type { Secrets } from "@astra-obi/server/secrets";
import type { Asset, Source, Space, Zone } from "@astra-obi/shared/proj";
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
      area: p.area ?? undefined,   // null when unset, though the SDK types it number
      city: p.city,
      tz: p.tz
    };
  }

  async zones(): Promise<Zone[]> {
    const res = await this.#client.zones();
    return res.zones.map((z) => ({
      id: z.id,
      name: z.name,
      type: z.type,
      parentZoneId: z.parent_zone_id,
      feedsSpaceIds: z.feeds_space_ids ?? [],
      fedByAssetIds: z.fed_by_asset_ids ?? [],
    }));
  }

  async spaces(): Promise<Space[]> {
    const res = await this.#client.spaces();
    return res.spaces.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      parentSpaceId: s.parent_space_id,
      parentZoneIds: s.parent_zone_ids ?? [],
      containsAssetIds: s.contains_asset_ids ?? [],
      fedByAssetIds: s.fed_by_asset_ids ?? [],
    }));
  }

  async assets(): Promise<Asset[]> {
    const res = await this.#client.assets();
    return res.assets.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      parentSpaceId: a.parent_space_id,
      parentZoneIds: a.parent_zone_ids ?? [],
      fedByAssetIds: a.fed_by_asset_ids ?? [],
      sourceIds: a.source_ids ?? [],
    }));
  }

  async sources(): Promise<Source[]> {
    const res = await this.#client.sources();
    return res.sources.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      addr: s.addr,
      enabled: s.enabled,
      parentAssetId: s.parent_asset_id,
    }));
  }
}
