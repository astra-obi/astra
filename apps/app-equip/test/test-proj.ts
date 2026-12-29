// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, System } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";

//////////////////////////////////////////////////////////////////////////
// testProj
//////////////////////////////////////////////////////////////////////////

/**
 * Return a project of `assets` and `systems`, with no points. In
 * each asset's list of what feeds it, a name in `systems` is a
 * system. The id of each asset and system is its name.
 */
export function testProj(assets: readonly AssetSpec[], systems: Readonly<Record<string, SystemSpec>> = {}): Proj {
  const isSystem = (id: string) => id in systems;
  return new Proj({
    meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [], spaces: [], sources: [], sourceMaps: [],
    systems: Object.entries(systems).map(([id, [type, assetIds, props = {}]]): System => ({
      id, name: id, type, assetIds, props, fedBySystemIds: [], feedsSystemIds: [], feedsSpaceIds: [],
    })),
    assets: assets.map(([id, type, fedBy = [], air_stream]): Asset => ({
      id, name: id, type, parentZoneIds: [], sourceIds: [],
      parentSystemIds: Object.entries(systems).filter(([, [, ids]]) => ids.includes(id)).map(([s]) => s),
      fedByAssetIds: fedBy.filter((f) => !isSystem(f)), fedBySystemIds: fedBy.filter(isSystem),
      props: air_stream === undefined ? {} : { air_stream },
    })),
  });
}

/** An asset: its name, type, what feeds it, its air stream. */
export type AssetSpec = [name: string, type: string, fedBy?: string[], airStream?: string];

/** A system: its type, its assets by name, and its props. */
export type SystemSpec = [type: string, assets: string[], props?: Record<string, string>];

//////////////////////////////////////////////////////////////////////////
// BUILDING
//////////////////////////////////////////////////////////////////////////

/**
 * A building with a system of each sort: outside air, through a
 * heat wheel; an AHU and its VAVs; exhaust; hot water, with a
 * unit heater; and a heat pump loop, which a heat exchanger
 * warms from the hot water. Its sensor and meters are in none.
 */
export const BUILDING = testProj([
  ["RA-1", "mech.duct", [], "return"],
  ["ERW-1", "mech.heat_wheel", ["RA-1"]],
  ["OAF-1", "mech.fan", ["ERW-1"], "outside"],
  ["EF-1", "mech.fan", ["ERW-1"], "relief"],
  ["AHU-1", "mech.ahu", ["OAF-1", "RA-1", "Hot Water"]],
  ["VAV-2", "mech.vav", ["AHU-1", "Hot Water"]],
  ["VAV-10", "mech.vav", ["AHU-1", "Hot Water"]],
  ["EF-2", "mech.fan", [], "exhaust"],
  ["B-1", "mech.boiler"],
  ["HWP-1", "mech.pump", ["B-1"]],
  ["CUH-1", "mech.unit_heater", ["Hot Water"]],
  ["HX-1", "mech.hx", ["HWP-1"]],
  ["CT-1", "mech.ct"],
  ["IAQ-1", "mech.iaq"],
  ["M-1", "elec.meter"],
  ["M-1A", "elec.meter", ["M-1"]],
], {
  "Loop": ["water", ["HX-1", "CT-1"], { fluid_loop: "condenser_water" }],
  "Hot Water": ["water", ["HX-1", "CUH-1", "HWP-1", "B-1"], { fluid_loop: "hot_water" }],
  "Toilet Exhaust": ["air", ["EF-2"], { air_stream: "exhaust" }],
  "Floor 1 Air": ["air", ["VAV-10", "VAV-2", "AHU-1"]],
  "Outside Air": ["air", ["EF-1", "OAF-1", "ERW-1", "RA-1"], { air_stream: "outside" }],
});
