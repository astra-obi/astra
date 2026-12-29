// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "../model.ts";
import type { Proj } from "../proj.ts";
import type { OutsideAir, Plant } from "../systems.ts";
import { handlerLayout, outsideAirLayout, terminalLayout } from "./air-layout.ts";
import { boardLayout } from "./board-layout.ts";
import type { Schematic } from "./schematic.ts";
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
   * Return the schematic of `plant` in `proj`, with none of its
   * assets marked.
   */
  layoutPlant(proj: Proj, plant: Plant): Schematic;

  /**
   * Return the schematic of outside air group `group` in `proj`,
   * out to the air handlers it serves.
   */
  layoutOutsideAir(proj: Proj, group: OutsideAir): Schematic;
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
  layout(proj: Proj, asset: Asset): Schematic | undefined {
    const layout = LAYOUTS[asset.type] ?? boardLayout;
    const points = asset.sourceIds.flatMap((id) => proj.points(id));
    return layout(proj, asset, points);
  }

  layoutPlant(proj: Proj, plant: Plant): Schematic {
    return drawPlant(proj, plant);
  }

  layoutOutsideAir(proj: Proj, group: OutsideAir): Schematic {
    return outsideAirLayout(proj, group);
  }
}

/** Layout of each asset type that has one, by Novant type. */
const LAYOUTS: Readonly<Record<string, typeof terminalLayout>> = {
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
  "mech.pump": plantLayout,
};
