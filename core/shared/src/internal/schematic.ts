// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { TILE_CELL, type TileSet } from "./tile.ts";

//////////////////////////////////////////////////////////////////////////
// Schematic
//////////////////////////////////////////////////////////////////////////

/**
 * A diagram of one asset, laid out on the tile grid. It says
 * which tiles go where, and which point each one shows, but not
 * how the tiles look. The server lays it out from the model, and
 * the browser draws it with whatever tiles it has.
 */
export interface Schematic {
  /** Width of the grid, in cells. */
  cols: number;

  /** Height of the grid, in cells. */
  rows: number;

  /** Tiles placed on the grid, drawn in this order. */
  tiles: PlacedTile[];

  /** Value tags, drawn over the tiles. */
  tags: PlacedTag[];
}

/**
 * A tile placed on the grid, with the points it shows. Its state
 * comes from the point in its "main" slot: it is on while that
 * point is on, and off otherwise.
 */
export interface PlacedTile {
  /** Name of the tile: "damper". */
  tile: string;

  /** Column of its top left cell. */
  col: number;

  /** Row of its top left cell. */
  row: number;

  /**
   * Degrees it is turned clockwise. Only connectors are turned,
   * so only they may be other than 0.
   */
  turn: 0 | 90 | 180 | 270;

  /**
   * Tone it takes while on, which picks its colour. A tile with
   * no tone never takes a colour.
   */
  tone?: SchematicTone;

  /**
   * Whether air or water runs through it against the way it is
   * drawn, such as at an outlet, where a duct end is turned to
   * face the other way.
   */
  reverse?: boolean;

  /** Text for its `label` layer, such as the space's name. */
  label?: string;

  /**
   * Id of the point that fills each of its slots. A layer with
   * no slot in its name, such as `val`, takes the "main" slot.
   * A layer named `val-sp` takes the "sp" slot.
   */
  slots: Record<string, string>;
}

/** A value tag: a point's name and value, beside its tile. */
export interface PlacedTag {
  /** Column of the cell it is centred in. */
  col: number;

  /** Row of the cell it is centred in. */
  row: number;

  /** Id of the point whose value it shows. */
  pointId: string;
}

//////////////////////////////////////////////////////////////////////////
// Tones
//////////////////////////////////////////////////////////////////////////

/**
 * Tones a tile can take. A tone names what a tile carries or
 * does, never a colour. Each has a CSS token,
 * `--astra-schematic-{tone}`, so a theme can change the colour
 * of every tile of that tone at once.
 */
export const SCHEMATIC_TONES = [
  // What air, water, or power it carries.
  "supply", "return", "outside", "exhaust",
  "chilled", "hot", "condenser",
  "power",

  // What it does: a motor running, such as a fan or pump, or
  // something heating or cooling, such as a coil.
  "run", "heat", "cool",
] as const;

/** Name of a tone, such as "supply" or "heat". */
export type SchematicTone = typeof SCHEMATIC_TONES[number];

//////////////////////////////////////////////////////////////////////////
// Drawing
//////////////////////////////////////////////////////////////////////////

/**
 * How a tile looks right now. The live schematic sets this from
 * point values as they change. The preview sets it by hand.
 */
export interface TileLook {
  /** Its state. Without one, it is off. */
  state?: "on" | "off" | "fault";

  /**
   * Its main value as a fraction from 0 to 1, for its `turn` and
   * `fill` layers.
   */
  pct?: number;

  /** Whether an alarm on one of its points is on. */
  alarm?: boolean;

  /** Text for its `val` layers, by slot: "main" or "sp". */
  vals?: Record<string, string>;
}

/** Text for a value tag. */
export interface TagText {
  /** Name of the point, above its value: "Damper". */
  name: string;

  /** The value and its unit: "38 %". */
  val: string;
}

/** Options for `drawSchematic`. */
export interface DrawOpts {
  /** Name of what it shows, for screen readers: "VAV 1-01". */
  label?: string;

  /** Return how a placed tile looks, if not off and empty. */
  look?: (placed: PlacedTile) => TileLook | undefined;

  /** Return the text of a tag, if not empty. */
  tagText?: (tag: PlacedTag) => TagText | undefined;
}

/**
 * Return the SVG markup for `schematic`, drawn with `tiles`.
 *
 * Each placed tile becomes a group marked with its tile name,
 * tone, and state, so CSS can colour and animate it. The id of
 * the point behind its state is written onto the group as
 * `data-point`, and so is the point behind each role layer, so
 * the live schematic can find what to update as values change.
 * Placeholder text in a tile's `val` and `label` layers is never
 * shown.
 *
 * Throw if a placed tile is not in `tiles`, or doesn't fit on
 * the grid.
 */
export function drawSchematic(schematic: Schematic, tiles: TileSet, opts: DrawOpts = {}): string {
  const w = schematic.cols * TILE_CELL;
  const h = schematic.rows * TILE_CELL;
  const label = opts.label === undefined ? "" : ` aria-label="${esc(opts.label)}"`;
  const parts = [
    ...schematic.tiles.map((p) => drawTile(schematic, tiles, p, opts.look?.(p))),
    ...schematic.tags.map((t) => drawTag(t, opts.tagText?.(t))),
  ];
  return `<svg class="astra-schematic" viewBox="0 0 ${w} ${h}" role="img"${label}>${parts.join("")}</svg>`;
}

/** Return the group for tile `placed`, looking like `look`. */
function drawTile(schematic: Schematic, tiles: TileSet, placed: PlacedTile, look: TileLook = {}): string {
  const tile = tiles[placed.tile];
  if (tile === undefined) throw new Error(`No tile named "${placed.tile}"`);

  // A quarter turn swaps the cells it covers across and down.
  const quarter = placed.turn === 90 || placed.turn === 270;
  const [cols, rows] = quarter ? [tile.rows, tile.cols] : [tile.cols, tile.rows];
  if (placed.col < 0 || placed.row < 0 || placed.col + cols > schematic.cols
    || placed.row + rows > schematic.rows) {
    throw new Error(`Tile "${placed.tile}" at ${placed.col}, ${placed.row} doesn't fit on the grid`);
  }

  // Turn the tile about its centre, then put its top left corner
  // on its cell.
  const [x, y] = [placed.col * TILE_CELL, placed.row * TILE_CELL];
  const transform = placed.turn === 0 ? `translate(${x} ${y})`
    : `translate(${x + cols * TILE_CELL / 2} ${y + rows * TILE_CELL / 2}) rotate(${placed.turn})`
      + ` translate(${-tile.cols * TILE_CELL / 2} ${-tile.rows * TILE_CELL / 2})`;

  const attrs = [
    `data-tile="${esc(tile.name)}"`,
    `data-state="${look.state ?? "off"}"`,
    placed.tone === undefined ? "" : `data-tone="${placed.tone}"`,
    placed.turn === 0 ? "" : `data-turn="${placed.turn}"`,
    placed.reverse ? "data-reverse" : "",
    look.alarm ? "data-alarm" : "",
    placed.slots.main === undefined ? "" : `data-point="${esc(placed.slots.main)}"`,
    look.pct === undefined ? "" : `style="--pct: ${look.pct}"`,
    `transform="${transform}"`,
  ];
  return `<g ${attrs.filter((a) => a !== "").join(" ")}>${fillRoles(tile.svg, placed, look)}</g>`;
}

/**
 * Return tile markup `svg` with the point of each role layer's
 * slot written onto it, and the text of its `val` and `label`
 * layers replaced.
 */
function fillRoles(svg: string, placed: PlacedTile, look: TileLook): string {
  // The tile build writes `data-role`, then `data-slot`, as the
  // last attributes of a layer's tag. A text layer's placeholder
  // runs to its closing tag.
  const layer = /<(\w+)([^>]*?) data-role="(\w+)"(?: data-slot="(\w+)")?(\/?)>(?:([^<]*)<\/text>)?/g;
  return svg.replace(layer, (_, tag: string, rest: string, role: string, slot: string | undefined,
    close: string, placeholder: string | undefined) => {
    const point = role === "label" ? undefined : placed.slots[slot ?? "main"];
    const open = `<${tag}${rest} data-role="${role}"${slot === undefined ? "" : ` data-slot="${slot}"`}`
      + `${point === undefined ? "" : ` data-point="${esc(point)}"`}${close}>`;
    if (placeholder === undefined) return open;
    const text = role === "label" ? placed.label : role === "val" ? look.vals?.[slot ?? "main"] : undefined;
    return `${open}${esc(text ?? "")}</text>`;
  });
}

/** Return the group for value tag `tag`, showing `text`. */
function drawTag(tag: PlacedTag, text?: TagText): string {
  const [x, y] = [(tag.col + 0.5) * TILE_CELL, tag.row * TILE_CELL];
  return `<g class="astra-schematic-tag" data-point="${esc(tag.pointId)}" transform="translate(${x} ${y})">`
    + `<text class="astra-schematic-tag-name" y="14">${esc(text?.name ?? "")}</text>`
    + `<text class="astra-schematic-tag-val" y="30">${esc(text?.val ?? "")}</text>`
    + `</g>`;
}

/** Return `s` escaped for use in XML text or an attribute. */
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
