// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "../model.ts";
import type { Proj } from "../proj.ts";
import { handlerLayout, terminalLayout } from "./air-layout.ts";
import type { Schematic } from "./schematic.ts";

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
}

//////////////////////////////////////////////////////////////////////////
// BlockTileLayout
//////////////////////////////////////////////////////////////////////////

/**
 * Astra's tile layout, named for the block model it reads. It
 * picks a layout by the asset's type, and lays it out by general
 * rules from the asset's points, so a schematic is usually right
 * but is never an as-built drawing.
 */
export class BlockTileLayout implements TileLayout {
  layout(proj: Proj, asset: Asset): Schematic | undefined {
    const layout = LAYOUTS[asset.type];
    if (layout === undefined) return undefined;
    const points = asset.sourceIds.flatMap((id) => proj.points(id));
    return layout(proj, asset, points);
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
};
