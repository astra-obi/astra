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
 * feeds what: its plants, which make and pump water, and what
 * the rest of its equipment hangs under.
 *
 *     const systems = Systems.of(cx.proj());
 *     for (const plant of systems.plants()) console.log(plant.name);
 *
 * What feeds what mixes air and water: a VAV is fed air by its
 * AHU and hot water by a pump. So a plant is apart from the
 * equipment its water serves, and equipment hangs under what
 * feeds it air, never under a pump. Nothing needs to be set up
 * for this, but it is only as right as what feeds what.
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

    // Name each plant for its water, and for its first asset too
    // if another plant has the same water.
    const base = (p: Plant) => p.loop === undefined ? "Water plant" : `${LOOP_NAMES[p.loop]} plant`;
    for (const p of found) {
      const same = found.filter((q) => base(q) === base(p)).length > 1;
      p.name = same ? `${base(p)} (${(p.makers[0] ?? p.pumps[0]).name})` : base(p);
    }
    this.#plants = found;
  }

  /** Return the plants, each named, by the name of its first asset. */
  plants(): readonly Plant[] {
    return this.#plants;
  }

  /**
   * Return the plant `asset` is in, as what makes its water, such
   * as a boiler, or as one of its pumps; undefined if none.
   */
  plantOf(asset: Asset): Plant | undefined {
    return this.#plantOf.get(asset.id);
  }

  /**
   * Return what `asset` hangs under in its system: the first
   * asset that feeds it air, or else the first that feeds it
   * anything but water; undefined if none does, or if it is in a
   * plant. A VAV hangs under its AHU, never under the pump that
   * feeds its reheat.
   */
  parent(asset: Asset): Asset | undefined {
    if (this.plantOf(asset) !== undefined) return undefined;
    const feeders = asset.fedByAssetIds.flatMap((id) => this.#proj.asset(id) ?? [])
      .filter((a) => !isPlantAsset(a));
    return feeders.find((a) => loopOf(this.#proj, a) === "air") ?? feeders[0];
  }

  /**
   * Return the assets above `asset` in its system, top first:
   * what it hangs under, what that hangs under, and so on; empty
   * if it hangs under nothing, as an asset in a plant doesn't.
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
   * Name of the plant, for its water: "Hot water plant", or "Hot
   * water plant (B-3)" if the project has another.
   */
  name: string;

  /** Water it carries, if known. */
  loop?: PlantLoop;

  /** What makes its water, by name, such as its boilers. */
  makers: Asset[];

  /** Its pumps, by name. */
  pumps: Asset[];

  /** What its water serves, by name. */
  loads: Asset[];
}

/** Water a plant carries. */
export type PlantLoop = "hot" | "chilled" | "condenser";

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Return true if asset `a` is in a plant: it makes or pumps water. */
function isPlantAsset(a: Asset): boolean {
  return makesWater(a) || a.type === "mech.pump";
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
    loads: assets.filter((a) => !has(a.id) && a.fedByAssetIds.some(has)).sort(byName),
  };
}
