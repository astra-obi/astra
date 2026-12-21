// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra dx for Novant, on @novant/sdk
//

import { Dx, DxRequestError } from "@astra-obi/server/internal/dx";
import type {
  Asset, Finding, PointVal, ProjMeta, Props, Source, SourceMap, Space, TrendQuery, Zone,
} from "@astra-obi/shared/model";
import { TrendFrame } from "@astra-obi/shared/trend-frame";
import type { PropDef, TypeDef, TypeDefs } from "@astra-obi/shared/type-defs";
import {
  type EnumState, type Finding as NovantFinding, NovantClient, NovantError, type Project, type SourceMapPoint, type TrendData as NovantTrendData,
  type TypedefList,
} from "@novant/sdk";

//////////////////////////////////////////////////////////////////////////
// NovantDx
//////////////////////////////////////////////////////////////////////////

/**
 * The dx of one Novant project, read with its API key. The key
 * is held only by its private client, never anywhere else.
 */
export class NovantDx extends Dx {
  readonly #client: NovantClient;

  /** Ctor, reading the project of Novant API key `apiKey`. */
  constructor(apiKey: string) {
    super();
    this.#client = new NovantClient({ apiKey });
  }

  async projMeta(): Promise<ProjMeta> {
    // TODO: drop cast once @novant/sdk types currency, version
    const p = await this.#client.project() as Project & { currency: string; version: string | number };
    return {
      id: p.proj_id,
      name: p.proj_name,
      version: String(p.version),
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
        props: props(p.props),
      })),
    }));
  }

  /**
   * Novant reads at most VALS_MAX_SOURCES sources at a time,
   * so read more in groups that size, all at once.
   */
  async vals(sourceIds: readonly string[], pointTypes?: readonly string[]): Promise<PointVal[]> {
    const types = pointTypes === undefined || pointTypes.length === 0 ? undefined : [...pointTypes];
    const reads = chunks(sourceIds, VALS_MAX_SOURCES).map(async (ids) => {
      const res = await this.#client.values({ source_ids: ids, point_types: types });
      return res.values.map((v) => ({
        id: v.id,
        val: v.val,
        status: v.status,
        errCode: v.err_code,
      }));
    });
    return (await Promise.all(reads)).flat();
  }

  async trends(query: TrendQuery): Promise<TrendFrame> {
    try {
      const res = await this.#client.trends({
        point_ids: query.pointIds,
        start_date: query.startDate,
        end_date: query.endDate,
        interval: query.interval ?? "auto",
        aggregate: query.aggregate ?? "auto",
      });
      return trendFrame(res, query.pointIds);
    } catch (err) {
      if (err instanceof NovantError && err.status === 400) {
        throw new DxRequestError(err.message);
      }
      throw err;
    }
  }

  /**
   * Novant reads at most 12 months at a time, so read a longer
   * span 12 months at a time.
   */
  async findings(startMonth: string, endMonth: string): Promise<Finding[]> {
    try {
      const reads = monthSpans(startMonth, endMonth, 12).map(async ([start, end]) => {
        const res = await this.#client.findings({ start_month: start, end_month: end });
        return res.findings.map((f) => finding(f, res.currency));
      });
      return (await Promise.all(reads)).flat();
    } catch (err) {
      if (err instanceof NovantError && err.status === 400) {
        throw new DxRequestError(err.message);
      }
      throw err;
    }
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

/** How many sources Novant reads the values of at a time. */
const VALS_MAX_SOURCES = 10;

//////////////////////////////////////////////////////////////////////////
// Mapping
//////////////////////////////////////////////////////////////////////////

/**
 * Return an entity's props, each value a string: Novant sends
 * them as strings, but for currency, a number.
 */
function props(raw: Record<string, unknown> | undefined): Props {
  const out: Props = {};
  for (const [k, v] of Object.entries(raw ?? {})) {
    if (typeof v === "string" || typeof v === "number") {
      out[k] = String(v);
    }
  }
  return out;
}

/**
 * Return Novant's trend data `res`, a row for each time, as a
 * frame: the times, and each of `pointIds`' vals at them; a
 * point with no column has a null for each.
 */
export function trendFrame(res: NovantTrendData, pointIds: readonly string[]): TrendFrame {
  return new TrendFrame({
    start: Date.parse(res.start),
    end: Date.parse(res.end),
    interval: res.interval as TrendFrame["interval"],
    aggregate: res.aggregate as TrendFrame["aggregate"],
    ts: res.trends.map((row) => Date.parse(row.ts)),
    pointIds,
    vals: Object.fromEntries(pointIds.map((id) => [id, res.trends.map((row) => row[id] ?? null)])),
  });
}

/**
 * Return Novant's finding `f` as Astra's: its avoidable cost,
 * which Novant gives in minor units of `currency`, such as
 * cents, in whole units, such as dollars.
 */
export function finding(f: NovantFinding, currency: string): Finding {
  return {
    id: f.id,
    inspector: f.inspector,
    rule: f.inspector_rule,
    month: f.month,
    title: f.title,
    details: f.details ?? undefined,
    recommendation: f.recommendation ?? undefined,
    zoneIds: f.zone_ids ?? [],
    spaceIds: f.space_ids ?? [],
    assetIds: f.asset_ids ?? [],
    sourceIds: f.source_ids ?? [],
    minutes: f.minutes ?? undefined,
    avoidableCost: f.avoidable_cost == null ? undefined : f.avoidable_cost / 10 ** minorDigits(currency),
  };
}

/**
 * Return months `start` to `end`, each "YYYY-MM", as spans of at
 * most `max` months, in order: [first, last] of each.
 */
export function monthSpans(start: string, end: string, max: number): [string, string][] {
  const index = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;
  const month = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
  const spans: [string, string][] = [];
  for (let i = index(start); i <= index(end); i += max) {
    spans.push([month(i), month(Math.min(i + max - 1, index(end)))]);
  }
  return spans;
}

/**
 * Return `items` in groups of at most `size`, in order: the last
 * group holds what is left.
 */
export function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/**
 * Return how many digits currency `currency` has after the
 * point: 2 for "USD", 0 for "JPY"; 2 if `Intl` does not know
 * it.
 */
function minorDigits(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** Return the types of one of Novant's typedef lists. */
function types(list: TypedefList): TypeDef[] {
  return list.types.map((t) => ({ id: t.id, name: t.name, desc: t.desc }));
}

/** Return the prop defs of one of Novant's typedef lists. */
function propDefs(list: TypedefList): PropDef[] {
  return list.props.map((p) => ({ id: p.id, name: p.name, type: p.type, desc: p.desc, values: p.values }));
}
