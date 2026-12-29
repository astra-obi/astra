// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point, System } from "../model.ts";
import type { Proj } from "../proj.ts";
import { handlerLayout, outsideAirLayout, terminalLayout } from "./air-layout.ts";
import { boardLayout } from "./board-layout.ts";
import { isOutsideAir } from "./outside-air.ts";
import type { Schematic } from "./schematic.ts";
import { systemParts } from "./system-parts.ts";
import { drawPlant, plantLayout } from "./water-layout.ts";

//////////////////////////////////////////////////////////////////////////
// TileLayout
//////////////////////////////////////////////////////////////////////////

/**
 * What lays out the schematic of an asset: which tiles go where,
 * and which point each one shows. Astra has one, the
 * `BlockTileLayout`. Its output is plain data, so another one
 * could replace it without changing how schematics are drawn.
 */
export interface TileLayout {
  /**
   * Return the schematic of `asset` in `proj`, or undefined if
   * there is no layout for its type yet.
   */
  layout(proj: Proj, asset: Asset): Schematic | undefined;

  /**
   * Return the schematic of `system` in `proj`: for water, the
   * whole loop, with none of its assets marked; for outside air,
   * its way in, out to the air handlers it serves; or else that
   * of its head. Undefined if it is none of these, such as
   * exhaust or lighting.
   */
  layoutSystem(proj: Proj, system: System): Schematic | undefined;
}

//////////////////////////////////////////////////////////////////////////
// BlockTileLayout
//////////////////////////////////////////////////////////////////////////

/**
 * Astra's tile layout, named for the block model it reads. It
 * picks a layout by the asset's type, and lays it out by general
 * rules from the asset's points, so a schematic is usually right
 * but is never an as-built drawing. A type with no layout of its
 * own gets a board, so every asset has a schematic.
 */
export class BlockTileLayout implements TileLayout {
  layout(proj: Proj, asset: Asset): Schematic {
    const layout = LAYOUTS[asset.type] ?? boardLayout;
    const points = asset.sourceIds.flatMap((id) => proj.points(id));
    return layout(proj, asset, points) ?? boardLayout(proj, asset, points);
  }

  layoutSystem(proj: Proj, system: System): Schematic | undefined {
    if (system.type === "water") return drawPlant(proj, system);
    if (isOutsideAir(system)) return outsideAirLayout(proj, system);
    const { head } = systemParts(proj, system);
    return head === undefined ? undefined : this.layout(proj, head);
  }
}

/** Layout of each asset type that has one, by Novant type. */
const LAYOUTS: Readonly<Record<string, Layout>> = {
  "mech.vav": terminalLayout,
  "mech.cav": terminalLayout,
  "mech.ahu": handlerLayout,
  "mech.rtu": handlerLayout,
  "mech.doas": handlerLayout,
  "mech.mau": handlerLayout,
  "mech.boiler": plantLayout,
  "mech.chiller": plantLayout,
  "mech.dry_cooler": plantLayout,
  "mech.ct": plantLayout,
  "mech.hx": plantLayout,
  "mech.water_heater": plantLayout,
  "mech.pump": plantLayout,
};

/**
 * Lays out an asset from its points, or returns undefined if it
 * can't, such as a boiler in no system.
 */
type Layout = (proj: Proj, asset: Asset, points: readonly Point[]) => Schematic | undefined;
