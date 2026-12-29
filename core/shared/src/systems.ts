// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { byName, LOOP_NAMES, loopOf, makersOf, makesWater } from "./internal/feeds.ts";
import type { Asset } from "./model.ts";
import type { Proj } from "./proj.ts";

//////////////////////////////////////////////////////////////////////////
// Systems
//////////////////////////////////////////////////////////////////////////

/**
 * How a project's equipment works together, worked out from what
 * feeds what: its plants, which make and pump water; its outside
 * air, the fans and heat wheels that bring air to its air
 * handlers; and what the rest of its equipment hangs under.
 *
 *     const systems = Systems.of(cx.proj());
 *     for (const plant of systems.plants()) console.log(plant.name);
 *
 * What feeds what mixes air and water: a VAV is fed air by its
 * AHU and hot water by a pump. So a plant is apart from the
 * equipment its water serves, and equipment hangs under what
 * feeds it air, never under a pump. An air handler heads its
 * system, though fans feed it, as people look for it first.
 * Nothing needs to be set up for this, but it is only as right
 * as what feeds what.
 */
export class Systems {
  /**
   * Return the systems of `proj`, worked out the first time they
   * are asked for and kept while it is.
   */
  static of(proj: Proj): Systems {
    let systems = Systems.#cache.get(proj);
    if (systems === undefined) {
      systems = new Systems(proj);
      Systems.#cache.set(proj, systems);
    }
    return systems;
  }

  static readonly #cache = new WeakMap<Proj, Systems>();

  /** @nodoc Construct from `proj`: use `Systems.of`. */
  private constructor(proj: Proj) {
    this.#proj = proj;
    const found: Plant[] = [];
    for (const a of proj.assets().toArray().sort(byName)) {
      if (!isPlantAsset(a) || this.#plantOf.has(a.id)) continue;
      const plant = gather(proj, a);
      found.push(plant);
      for (const m of [...plant.makers, ...plant.pumps]) this.#plantOf.set(m.id, plant);
    }

    // Each plant's terminals: what feeds nothing and is fed by
    // nothing but it, and isn't an air handler.
    const feeds = new Set(proj.assets().toArray().flatMap((a) => a.fedByAssetIds));
    for (const a of proj.assets().toArray().sort(byName)) {
      if (this.#plantOf.has(a.id) || HANDLER_TYPES.has(a.type) || feeds.has(a.id)) continue;
      const plants = new Set(a.fedByAssetIds.map((id) => this.#plantOf.get(id)));
      const [plant] = plants;
      if (plants.size !== 1 || plant === undefined) continue;
      plant.terminals.push(a);
      this.#plantOf.set(a.id, plant);
    }

    // Name each plant for its water, and for its first asset too
    // if another plant has the same water.
    const base = (p: Plant) => p.loop === undefined ? "Water" : LOOP_NAMES[p.loop];
    for (const p of found) {
      const same = found.filter((q) => base(q) === base(p)).length > 1;
      p.name = same ? `${base(p)} (${(p.makers[0] ?? p.pumps[0]).name})` : base(p);
    }
    this.#plants = found;

    // Outside air: each set of parts joined by what feeds what,
    // named as plants are.
    const parts = outsideAirParts(proj);
    const groups: OutsideAir[] = [];
    for (const a of proj.assets().toArray().sort(byName)) {
      if (!parts.has(a.id) || this.#airOf.has(a.id)) continue;
      const group = gatherAir(proj, a, parts);
      groups.push(group);
      for (const m of group.assets) this.#airOf.set(m.id, group);
    }
    for (const g of groups) {
      if (groups.length > 1) g.name = `Outside Air (${g.assets[0].name})`;
    }
    this.#outsideAir = groups;
  }

  /** Return the plants, each named, by the name of its first asset. */
  plants(): readonly Plant[] {
    return this.#plants;
  }

  /**
   * Return the plant `asset` is in, as what makes its water, such
   * as a boiler, as one of its pumps, or as one of its terminals;
   * undefined if none.
   */
  plantOf(asset: Asset): Plant | undefined {
    return this.#plantOf.get(asset.id);
  }

  /**
   * Return the outside air groups, each named, by the name of its
   * first asset.
   */
  outsideAir(): readonly OutsideAir[] {
    return this.#outsideAir;
  }

  /**
   * Return the outside air group `asset` is in, as a fan or heat
   * wheel that brings air to an air handler; undefined if none.
   */
  outsideAirOf(asset: Asset): OutsideAir | undefined {
    return this.#airOf.get(asset.id);
  }

  /**
   * Return the outside air assets air goes through on its way to
   * air handler `asset`, in that order, such as an outside air
   * fan then a heat wheel; empty if no outside air feeds it. It
   * follows the outside air up from `asset`, by each asset's
   * first feed that brings it outside air, so a relief fan,
   * which takes air the other way, is never in it.
   */
  outsideAirTo(asset: Asset): Asset[] {
    const chain: Asset[] = [];
    const parts = new Set(this.#airOf.keys());
    for (let a = airFeed(this.#proj, asset, parts); a !== undefined && !chain.some((c) => c.id === a!.id);
      a = airFeed(this.#proj, a, parts)) {
      chain.unshift(a);
    }
    return chain;
  }

  /**
   * Return what brings the building's air back to `asset`, as a
   * return main does to an AHU or a heat wheel's other side: the
   * first that feeds it that `isReturn` says does; undefined if
   * none.
   */
  returnAirTo(asset: Asset): Asset | undefined {
    return asset.fedByAssetIds.flatMap((id) => this.#proj.asset(id) ?? []).find(isReturn);
  }

  /**
   * Return true if `asset` brings the building's air back to
   * what it feeds, as a return main does: its `air_stream` is
   * "return", and it isn't an air handler. It is in no outside
   * air group, though it feeds a heat wheel's other side.
   */
  isReturn(asset: Asset): boolean {
    return isReturn(asset);
  }

  /**
   * Return the plant or outside air group `asset` is in;
   * undefined if neither.
   */
  groupOf(asset: Asset): Plant | OutsideAir | undefined {
    return this.plantOf(asset) ?? this.outsideAirOf(asset);
  }

  /**
   * Return true if `asset` conditions air and so heads a system,
   * as an AHU, RTU, or heat pump does.
   */
  isHandler(asset: Asset): boolean {
    return HANDLER_TYPES.has(asset.type);
  }

  /**
   * Return true if `asset` takes air out of the building for a
   * local load: a fan whose `air_stream` is "exhaust", or a
   * kitchen or fume hood. A relief fan is not, as it balances the
   * outside air an air handler takes in.
   */
  isExhaust(asset: Asset): boolean {
    return EXHAUST_TYPES.has(asset.type) || (asset.type === "mech.fan" && asset.props.air_stream === "exhaust");
  }

  /**
   * Return what `asset` hangs under in its system: the first
   * asset that feeds it air, or else the first that feeds it
   * anything but water; undefined if none does, or if it is in a
   * plant or outside air group. A VAV hangs under its AHU, never
   * under the pump that feeds its reheat, and an AHU under
   * nothing, though an outside air fan or return main feeds it.
   */
  parent(asset: Asset): Asset | undefined {
    if (this.groupOf(asset) !== undefined) return undefined;
    const feeders = asset.fedByAssetIds.flatMap((id) => this.#proj.asset(id) ?? [])
      .filter((a) => !isPlantAsset(a) && !this.#airOf.has(a.id) && !isReturn(a));
    return feeders.find((a) => loopOf(this.#proj, a) === "air") ?? feeders[0];
  }

  /**
   * Return the assets above `asset` in its system, top first:
   * what it hangs under, what that hangs under, and so on; empty
   * if it hangs under nothing, as an asset in a plant or outside
   * air group doesn't.
   */
  path(asset: Asset): Asset[] {
    const path: Asset[] = [];
    const seen = new Set([asset.id]);
    for (let up = this.parent(asset); up !== undefined && !seen.has(up.id); up = this.parent(up)) {
      seen.add(up.id);
      path.unshift(up);
    }
    return path;
  }

  readonly #proj: Proj;
  readonly #plants: Plant[];
  readonly #plantOf = new Map<string, Plant>();
  readonly #outsideAir: OutsideAir[];
  readonly #airOf = new Map<string, OutsideAir>();
}

//////////////////////////////////////////////////////////////////////////
// Plant
//////////////////////////////////////////////////////////////////////////

/**
 * A loop of water and the assets on it: what makes its water,
 * such as boilers, and the pumps that move it.
 */
export interface Plant {
  /** Id of the plant, made from its first asset's: "plant:a.34". */
  id: string;

  /**
   * Name of the plant, for its water: "Hot Water", or "Hot Water
   * (B-3)" if the project has another.
   */
  name: string;

  /** Water it carries, if known. */
  loop?: PlantLoop;

  /** What makes its water, by name, such as its boilers. */
  makers: Asset[];

  /** Its pumps, by name. */
  pumps: Asset[];

  /**
   * Equipment only its water serves, which feeds nothing and
   * isn't an air handler, such as unit heaters, by name.
   */
  terminals: Asset[];

  /** What its water serves, its terminals too, by name. */
  loads: Asset[];
}

/** Water a plant carries. */
export type PlantLoop = "hot" | "chilled" | "condenser";

//////////////////////////////////////////////////////////////////////////
// OutsideAir
//////////////////////////////////////////////////////////////////////////

/**
 * The fans, heat wheels, and such that bring outside air to air
 * handlers, joined by what feeds what: an outside air fan and
 * the heat wheel it feeds, which feeds two AHUs.
 */
export interface OutsideAir {
  /** Id of the group, made from its first asset's: "air:a.32". */
  id: string;

  /**
   * Name of the group: "Outside Air", or "Outside Air (OAF-1)" if
   * the project has another.
   */
  name: string;

  /**
   * Its assets, in the order air goes through them, such as its
   * fan, then its heat wheel.
   */
  assets: Asset[];

  /** Air handlers it feeds, by name. */
  serves: Asset[];
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Types of asset that condition air and head a system. */
const HANDLER_TYPES: ReadonlySet<string> = new Set([
  "mech.ahu", "mech.rtu", "mech.doas", "mech.mau", "mech.hp", "mech.fcu", "mech.crac",
]);

/**
 * Types of asset that move or treat air but don't condition it,
 * so are outside air if they feed an air handler.
 */
const PART_TYPES: ReadonlySet<string> = new Set([
  "mech.fan", "mech.heat_wheel", "mech.erv", "mech.hrv", "mech.damper", "mech.filter", "mech.duct",
]);

/**
 * Values of a fan's `air_stream` for air it takes out of the
 * building, against the way outside air comes in.
 */
const AWAY_STREAMS: ReadonlySet<string> = new Set(["relief", "exhaust", "return"]);

/**
 * Types of asset that pass outside air in and the building's air
 * out side by side, as a heat wheel does.
 */
const WHEEL_TYPES: ReadonlySet<string> = new Set(["mech.heat_wheel", "mech.erv", "mech.hrv"]);

/** Types of asset that are exhaust whatever their props. */
const EXHAUST_TYPES: ReadonlySet<string> = new Set(["mech.kitchen_hood", "mech.fume_hood"]);

/** Return true if `a` is return air, as `Systems.isReturn` says. */
function isReturn(a: Asset): boolean {
  return a.props.air_stream === "return" && !HANDLER_TYPES.has(a.type);
}

/** Return true if asset `a` is in a plant: it makes or pumps water. */
function isPlantAsset(a: Asset): boolean {
  return makesWater(a) || a.type === "mech.pump";
}

/**
 * Return the first asset of `parts` that feeds `a` outside air:
 * one that feeds it, but isn't a fan taking air the other way,
 * as a relief or exhaust fan is; undefined if none does.
 */
function airFeed(proj: Proj, a: Asset, parts: ReadonlySet<string>): Asset | undefined {
  return a.fedByAssetIds.flatMap((id) => parts.has(id) ? proj.asset(id) ?? [] : [])
    .find((f) => !AWAY_STREAMS.has(f.props.air_stream ?? ""));
}

/**
 * Return the plant of `start`, a boiler, chiller, cooler, or
 * pump, not yet named.
 *
 * It starts from `start` and what makes its water, then takes in
 * each pump fed by what is in, and what makes the water of each
 * pump that is in, until no more join. What it serves is what
 * its assets feed that isn't in it.
 */
function gather(proj: Proj, start: Asset): Plant {
  const makers = new Map<string, Asset>();
  const pumps = new Map<string, Asset>();
  (makesWater(start) ? makers : pumps).set(start.id, start);
  for (const m of makersOf(proj, start)) makers.set(m.id, m);

  const assets = proj.assets().toArray();
  const has = (id: string) => makers.has(id) || pumps.has(id);
  for (let grew = true; grew;) {
    grew = false;
    for (const a of assets) {
      if (a.type === "mech.pump" && !pumps.has(a.id) && a.fedByAssetIds.some(has)) {
        pumps.set(a.id, a);
        grew = true;
      }
    }
    for (const p of pumps.values()) {
      for (const m of makersOf(proj, p)) {
        if (makers.has(m.id)) continue;
        makers.set(m.id, m);
        grew = true;
      }
    }
  }

  const sorted = (m: Map<string, Asset>) => [...m.values()].sort(byName);
  const loop = [...sorted(makers), ...sorted(pumps)].map((a) => loopOf(proj, a))
    .find((l): l is PlantLoop => l !== undefined && l !== "air");
  const first = sorted(makers)[0] ?? sorted(pumps)[0];
  return {
    id: `plant:${first.id}`,
    name: "",
    ...loop === undefined ? {} : { loop },
    makers: sorted(makers),
    pumps: sorted(pumps),
    terminals: [],
    loads: assets.filter((a) => !has(a.id) && a.fedByAssetIds.some(has)).sort(byName),
  };
}

/**
 * Return the ids of the assets in `proj` that are outside air:
 * each asset of a part type that feeds an air handler, or feeds
 * one that is outside air; and each fed by a heat wheel that is,
 * as a relief fan is, which takes the building's air out
 * through the wheel's other side. Return air is never outside
 * air, though it feeds both, as a return main does.
 */
function outsideAirParts(proj: Proj): Set<string> {
  const parts = new Set<string>();
  const add = (fed: Asset) => {
    for (const id of fed.fedByAssetIds) {
      const a = proj.asset(id);
      if (a === undefined || !PART_TYPES.has(a.type) || isReturn(a) || parts.has(a.id)) continue;
      parts.add(a.id);
      add(a);
    }
  };
  for (const a of proj.assets()) {
    if (HANDLER_TYPES.has(a.type)) add(a);
  }
  for (const a of proj.assets()) {
    const wheel = a.fedByAssetIds.some((id) => parts.has(id) && WHEEL_TYPES.has(proj.asset(id)?.type ?? ""));
    if (wheel && PART_TYPES.has(a.type)) parts.add(a.id);
  }
  return parts;
}

/**
 * Return the outside air group of `start`, one of `parts`, named
 * "Outside Air".
 *
 * It takes in each of `parts` that feeds or is fed by one that
 * is in, until no more join, then puts them in the order air
 * goes through them: first the way outside air comes to the
 * handlers, by each asset's first feed, as fan then heat wheel;
 * then the rest, such as a relief fan, by name where the order
 * doesn't say.
 */
function gatherAir(proj: Proj, start: Asset, parts: ReadonlySet<string>): OutsideAir {
  const assets = proj.assets().toArray().filter((a) => parts.has(a.id)).sort(byName);
  const ins = new Set([start.id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const a of assets) {
      if (ins.has(a.id)) continue;
      const joins = a.fedByAssetIds.some((id) => ins.has(id))
        || assets.some((b) => ins.has(b.id) && b.fedByAssetIds.includes(a.id));
      if (joins) {
        ins.add(a.id);
        grew = true;
      }
    }
  }

  // In order: first the way outside air comes, from what feeds a
  // handler up by each one's first feed of outside air; then the
  // rest, each once all that feed it are, and any left, as in a
  // loop of what feeds what, after.
  const left = assets.filter((a) => ins.has(a.id));
  const ordered: Asset[] = [];
  const take = (a: Asset) => ordered.unshift(...left.splice(left.indexOf(a), 1));
  const handlers = proj.assets().toArray().filter((a) => HANDLER_TYPES.has(a.type)).sort(byName);
  const handler = handlers.find((h) => airFeed(proj, h, ins) !== undefined);
  let main = handler === undefined ? undefined : airFeed(proj, handler, ins);
  while (main !== undefined && left.some((a) => a.id === main!.id)) {
    take(left.find((a) => a.id === main!.id)!);
    main = airFeed(proj, main, ins);
  }
  while (left.length > 0) {
    const i = left.findIndex((a) => !a.fedByAssetIds.some((id) => left.some((b) => b.id === id)));
    ordered.push(...left.splice(i < 0 ? 0 : i, 1));
  }

  const serves = proj.assets().toArray()
    .filter((a) => HANDLER_TYPES.has(a.type) && a.fedByAssetIds.some((id) => ins.has(id))).sort(byName);
  return { id: `air:${ordered[0].id}`, name: "Outside Air", assets: ordered, serves };
}
