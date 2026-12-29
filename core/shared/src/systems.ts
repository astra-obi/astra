// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { byName } from "./internal/by-name.ts";
import type { Asset } from "./model.ts";
import type { Proj } from "./proj.ts";

export { systemParts, type SystemParts } from "./internal/system-parts.ts";

//////////////////////////////////////////////////////////////////////////
// Systems
//////////////////////////////////////////////////////////////////////////

/**
 * How a project's equipment works together, worked out from what
 * feeds what: its systems of air, such as an AHU and its VAVs;
 * its plants, which make and pump water; and what each piece of
 * equipment hangs under.
 *
 *     const systems = Systems.of(cx.proj());
 *     for (const s of systems.all()) console.log(s.name);
 *
 * What feeds what mixes air and water: a VAV is fed air by its
 * AHU and hot water by a pump. So a plant is apart from the
 * equipment its water serves, and equipment hangs under what
 * feeds it air, never under a pump. An air handler heads its
 * system, though fans feed it, as people look for it first. The
 * fans and heat wheels that bring it outside air are a system
 * of their own, as they often serve several air handlers.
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
      if (!isPlantAsset(a) || this.#systemOf.has(a.id)) continue;
      const plant = gather(proj, a);
      found.push(plant);
      for (const m of plant.assets) this.#systemOf.set(m.id, plant);
    }

    // Each plant's terminals: what feeds nothing and is fed by
    // nothing but it, and isn't an air handler.
    const feeds = new Set(proj.assets().toArray().flatMap((a) => a.fedByAssetIds));
    for (const a of proj.assets().toArray().sort(byName)) {
      if (this.#systemOf.has(a.id) || HANDLER_TYPES.has(a.type) || feeds.has(a.id)) continue;
      const by = new Set(a.fedByAssetIds.map((id) => this.#systemOf.get(id)));
      const plant = by.size === 1 ? found.find((p) => by.has(p)) : undefined;
      if (plant === undefined) continue;
      plant.terminals.push(a);
      plant.assets.push(a);
      this.#systemOf.set(a.id, plant);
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
    const outside: DerivedSystem[] = [];
    for (const a of proj.assets().toArray().sort(byName)) {
      if (!parts.has(a.id) || this.#systemOf.has(a.id)) continue;
      const system = gatherAir(proj, a, parts);
      outside.push(system);
      for (const m of system.assets) this.#systemOf.set(m.id, system);
    }
    for (const s of outside) {
      if (outside.length > 1) s.name = `Outside Air (${s.assets[0].name})`;
    }
    this.#outsideParts = new Set(outside.flatMap((s) => s.assets.map((a) => a.id)));

    // Each air handler's system, then what is under it, down to
    // any air handler it feeds, which heads its own.
    const headed = new Map<string, DerivedSystem>();
    for (const a of proj.assets().toArray().sort(byName)) {
      if (!HANDLER_TYPES.has(a.type)) continue;
      const system: DerivedSystem = { id: `air:${a.id}`, name: a.name, kind: "air", head: a, assets: [a], serves: [] };
      headed.set(a.id, system);
      this.#systemOf.set(a.id, system);
    }
    for (const a of proj.assets().toArray().sort(byName)) {
      const above = this.path(a).findLast((up) => headed.has(up.id));
      if (above === undefined) continue;
      const system = headed.get(above.id)!;
      system.serves.push(a);
      if (!headed.has(a.id)) this.#systemOf.set(a.id, system);
    }
    this.#all = [...outside, ...headed.values(), ...found];
  }

  /**
   * Return every system, each named: the outside air, then each
   * air handler's, then the plants, each by the name of its
   * first asset.
   */
  all(): readonly DerivedSystem[] {
    return this.#all;
  }

  /** Return the plants, each named, by the name of its first asset. */
  plants(): readonly Plant[] {
    return this.#plants;
  }

  /**
   * Return the system `asset` is in; undefined if none. An air
   * handler is in the one it heads, and a VAV in that of the
   * nearest air handler above it. A boiler, a pump, or a unit
   * heater that only one plant feeds is in its plant, and a fan
   * or heat wheel that brings air to an air handler is in the
   * outside air. What is under no air handler and in neither of
   * those, such as a return main, is in none.
   */
  systemOf(asset: Asset): DerivedSystem | undefined {
    return this.#systemOf.get(asset.id);
  }

  /**
   * @nodoc Return the outside air assets air goes through on
   * its way to air handler `asset`, in that order, such as an
   * outside air fan then a heat wheel; empty if no outside air
   * feeds it. It follows the outside air up from `asset`, by
   * each asset's first feed that brings it outside air, so a
   * relief fan, which takes air the other way, is never in it.
   */
  outsideAirTo(asset: Asset): Asset[] {
    const chain: Asset[] = [];
    for (let a = airFeed(this.#proj, asset, this.#outsideParts); a !== undefined && !chain.some((c) => c.id === a!.id);
      a = airFeed(this.#proj, a, this.#outsideParts)) {
      chain.unshift(a);
    }
    return chain;
  }

  /**
   * @nodoc Return what brings the building's air back to
   * `asset`, as a return main does to an AHU or a heat wheel's
   * other side: the first that feeds it whose `air_stream` is
   * "return", and that isn't an air handler; undefined if none.
   */
  returnAirTo(asset: Asset): Asset | undefined {
    return asset.fedByAssetIds.flatMap((id) => this.#proj.asset(id) ?? []).find(isReturn);
  }

  /**
   * Return what `asset` hangs under in its system: the first
   * asset that feeds it air, or else the first that feeds it
   * anything but water; undefined if none does, or if it is in a
   * plant or the outside air. A VAV hangs under its AHU, never
   * under the pump that feeds its reheat, and an AHU under
   * nothing, though an outside air fan or return main feeds it.
   */
  parent(asset: Asset): Asset | undefined {
    const system = this.systemOf(asset);
    if (system !== undefined && system.head === undefined) return undefined;
    const feeders = asset.fedByAssetIds.flatMap((id) => this.#proj.asset(id) ?? [])
      .filter((a) => !isPlantAsset(a) && !this.#outsideParts.has(a.id) && !isReturn(a));
    return feeders.find((a) => loopOf(this.#proj, a) === "air") ?? feeders[0];
  }

  /**
   * Return the assets above `asset` in its system, top first:
   * what it hangs under, what that hangs under, and so on; empty
   * if it hangs under nothing, as an asset in a plant or the
   * outside air doesn't.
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
  readonly #all: DerivedSystem[];
  readonly #plants: Plant[];
  readonly #outsideParts: ReadonlySet<string>;
  readonly #systemOf = new Map<string, DerivedSystem>();
}

//////////////////////////////////////////////////////////////////////////
// DerivedSystem
//////////////////////////////////////////////////////////////////////////

/**
 * Equipment that works together to move air or water, and what
 * it serves, worked out from what feeds what: not the `System`
 * of a project's model, which is set up in Novant. There are
 * three sorts:
 *
 * - An air handler, its `head`, which serves what hangs under
 *   it, such as an AHU and its VAVs.
 * - Outside air: the fans, heat wheels, and such that bring
 *   outside air to the air handlers they serve. It has no head.
 * - A loop of water, which is a `Plant`. It has no head either.
 */
export interface DerivedSystem {
  /**
   * Id of the system, made from its first asset's: "air:a.3", or
   * "plant:a.34" for a plant.
   */
  id: string;

  /**
   * Name of the system: its head's, such as "AHU-1"; "Outside
   * Air"; or a plant's water, such as "Hot Water". If two would
   * be named the same, each of those with no head has its first
   * asset's name too: "Outside Air (OAF-1)".
   */
  name: string;

  /** What it moves. */
  kind: "air" | "water";

  /** Air handler that heads it, if one does. */
  head?: Asset;

  /**
   * Its own equipment: its head; or for outside air, each fan
   * and such, in the order air goes through them; or for a
   * plant, what makes its water, its pumps, then its terminals.
   */
  assets: Asset[];

  /**
   * Equipment it serves, by name. An air handler that another
   * one feeds is here, but what hangs under it is in its own
   * system. A plant's terminals are here too.
   */
  serves: Asset[];
}

//////////////////////////////////////////////////////////////////////////
// Plant
//////////////////////////////////////////////////////////////////////////

/**
 * A system of water: one loop, with what makes its water, such
 * as boilers, and the pumps that move it.
 */
export interface Plant extends DerivedSystem {
  /** What it moves, always water. */
  kind: "water";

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
}

/** Water a plant carries. */
export type PlantLoop = "hot" | "chilled" | "condenser";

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

/**
 * Return true if `a` brings the building's air back to what it
 * feeds, as a return main does: its `air_stream` is "return",
 * and it isn't an air handler.
 */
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
    kind: "water",
    ...loop === undefined ? {} : { loop },
    assets: [...sorted(makers), ...sorted(pumps)],
    makers: sorted(makers),
    pumps: sorted(pumps),
    terminals: [],
    serves: assets.filter((a) => !has(a.id) && a.fedByAssetIds.some(has)).sort(byName),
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
 * Return the outside air system `start` is in, one of `parts`,
 * named "Outside Air".
 *
 * It takes in each of `parts` that feeds or is fed by one that
 * is in, until no more join, then puts them in the order air
 * goes through them: first the way outside air comes to the
 * handlers, by each asset's first feed, as fan then heat wheel;
 * then the rest, such as a relief fan, by name where the order
 * doesn't say.
 */
function gatherAir(proj: Proj, start: Asset, parts: ReadonlySet<string>): DerivedSystem {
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
  return { id: `air:${ordered[0].id}`, name: "Outside Air", kind: "air", assets: ordered, serves };
}

/**
 * Return what makes the water asset `a` carries: `a` itself if
 * it is a boiler, chiller, or the like, or else what makes the
 * water of what feeds it, as for a pump.
 */
function makersOf(proj: Proj, a: Asset, seen: ReadonlySet<string> = new Set()): Asset[] {
  if (makesWater(a)) return [a];
  if (seen.has(a.id)) return [];
  return a.fedByAssetIds.flatMap((id) => {
    const feeder = proj.asset(id);
    return feeder === undefined ? [] : makersOf(proj, feeder, new Set([...seen, a.id]));
  });
}

/**
 * Return true if asset `a` makes the water it feeds, as a
 * boiler, chiller, dry cooler, or cooling tower does.
 */
function makesWater(a: Asset): boolean {
  return WATER_TYPES[a.type] !== undefined;
}

/**
 * Return what asset `a` carries to what it feeds: air, or hot,
 * chilled, or condenser water; undefined if it isn't known. A
 * pump carries what its `fluid_loop` says, or else what the
 * asset that feeds it does, such as hot water from a boiler.
 */
function loopOf(proj: Proj, a: Asset, seen: ReadonlySet<string> = new Set()): Loop | undefined {
  if (AIR_TYPES.includes(a.type)) return "air";
  const own = WATER_TYPES[a.type];
  if (own !== undefined) return own;
  if (a.type !== "mech.pump" || seen.has(a.id)) return undefined;
  const fluid = a.props.fluid_loop ?? "";
  const named = FLUIDS.find(([re]) => re.test(fluid))?.[1];
  if (named !== undefined) return named;
  for (const id of a.fedByAssetIds) {
    const feeder = proj.asset(id);
    const loop = feeder === undefined ? undefined : loopOf(proj, feeder, new Set([...seen, a.id]));
    if (loop !== undefined && loop !== "air") return loop;
  }
  return undefined;
}

/** What an asset carries to what it feeds. */
type Loop = "air" | "hot" | "chilled" | "condenser";

/** Asset types that feed what they feed air. */
const AIR_TYPES = [
  "mech.ahu", "mech.rtu", "mech.doas", "mech.mau", "mech.erv", "mech.hrv", "mech.heat_wheel", "mech.hp",
  "mech.fan",
];

/** Asset types that make the water they feed, by its loop. */
const WATER_TYPES: Readonly<Record<string, Loop>> = {
  "mech.boiler": "hot",
  "mech.chiller": "chilled",
  "mech.ct": "condenser",
  "mech.dry_cooler": "condenser",
};

/** Name of the water of each loop of water. */
const LOOP_NAMES: Readonly<Record<Exclude<Loop, "air">, string>> = {
  hot: "Hot Water",
  chilled: "Chilled Water",
  condenser: "Condenser Water",
};

/** Patterns of a pump's `fluid_loop`, and the loop each is. */
const FLUIDS: readonly [RegExp, Loop][] = [
  [/hot|heat/, "hot"],
  [/chill/, "chilled"],
  [/condens/, "condenser"],
];
