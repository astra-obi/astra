// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra dx for Novant, on @novant/sdk
//

import { Dx, type ProjMeta } from "@astra-obi/server/dx";
import type { Secrets } from "@astra-obi/server/secrets";
import type { Asset, Point, PointVal, Props, Source, SourceMap, Space, Zone } from "@astra-obi/shared/model";
import type { PropDef, TypeDef, TypeDefs } from "@astra-obi/shared/type-defs";
import { type EnumState, NovantClient, type Project, type SourceMapPoint, type TypedefList } from "@novant/sdk";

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
    // TODO: drop the cast once @novant/sdk types currency
    const p = await this.#client.project() as Project & { currency: string };
    return {
      id: p.proj_id,
      name: p.proj_name,
      area: p.area ?? undefined,   // null when unset, though the SDK types it number
      city: p.city,
      tz: p.tz,
      currency: p.currency,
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
      props: props(s.props),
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
      props: props(a.props),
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
      bound: s.bound,
      sourceMapId: s.source_map_id,
      parentAssetId: s.parent_asset_id,
    }));
  }

  async sourceMaps(): Promise<SourceMap[]> {
    const res = await this.#client.sourceMaps();
    return res.source_maps.map((m) => ({
      id: m.id,
      name: m.name,
      points: m.points.map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type,
        addr: p.addr,
        kind: p.kind,
        unit: p.unit,
        // TODO: drop the cast once @novant/sdk gives source map
        // points their enum_states, as it does points
        enumStates: (p as SourceMapPoint & { enum_states?: EnumState[] }).enum_states
          ?.map((e) => ({ val: e.val, name: e.name })),
        desc: p.desc,
        writable: p.writable,
      })),
    }));
  }

  async points(sourceId: string): Promise<Point[]> {
    const res = await this.#client.points({ source_id: sourceId });
    return res.points.map((p) => ({
      id: p.id,
      name: p.name,
      type: p.type,
      addr: p.addr,
      kind: p.kind,
      unit: p.unit,
      enumStates: p.enum_states?.map((e) => ({ val: e.val, name: e.name })),
      desc: p.desc,
      writable: p.writable,
    }));
  }

  async values(sourceId: string): Promise<PointVal[]> {
    const res = await this.#client.values({ source_id: sourceId });
    return res.values.map((v) => ({
      id: v.id,
      val: v.val,
      status: v.status,
      errCode: v.err_code,
    }));
  }

  async typeDefs(): Promise<TypeDefs> {
    const [zones, spaces, assets] = await Promise.all([
      this.#client.typedefZones(),
      this.#client.typedefSpaces(),
      this.#client.typedefAssets(),
    ]);
    return {
      zoneTypes:  types(zones),
      spaceTypes: types(spaces),
      spaceProps: propDefs(spaces),
      assetTypes: types(assets),
      assetProps: propDefs(assets),
    };
  }
}

//////////////////////////////////////////////////////////////////////////
// Mapping
//////////////////////////////////////////////////////////////////////////

/** Return an entity's props, keeping only values JSON can carry as they are. */
function props(raw: Record<string, unknown> | undefined): Props {
  const out: Props = {};
  for (const [k, v] of Object.entries(raw ?? {})) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      out[k] = v;
    }
  }
  return out;
}

/** Return the types of one of Novant's typedef lists. */
function types(list: TypedefList): TypeDef[] {
  return list.types.map((t) => ({ id: t.id, name: t.name, desc: t.desc }));
}

/** Return the prop defs of one of Novant's typedef lists. */
function propDefs(list: TypedefList): PropDef[] {
  return list.props.map((p) => ({ id: p.id, name: p.name, type: p.type, desc: p.desc, values: p.values }));
}
