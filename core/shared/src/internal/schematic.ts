// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point, PointVal } from "../model.ts";
import { TILE_CELL, type TileSet } from "./tile.ts";

//////////////////////////////////////////////////////////////////////////
// Schematic
//////////////////////////////////////////////////////////////////////////

/**
 * A diagram of one asset, laid out on the tile grid. It says
 * which tiles go where, and which point each one shows, but not
 * how the tiles look. A `TileLayout` lays it out from the
 * model, and it is drawn with whatever tiles there are.
 */
export interface Schematic {
  /** What it shows, as a heading: "Airflow and reheat". */
  title: string;

  /** Width of the grid, in cells. */
  cols: number;

  /** Height of the grid, in cells. */
  rows: number;

  /** Tiles placed on the grid, drawn in this order. */
  tiles: PlacedTile[];

  /** Value tags, drawn over the tiles. */
  tags: PlacedTag[];

  /**
   * Links to the assets that feed it, each drawn where it joins:
   * what feeds it air at its inlet, and what feeds it water
   * under the coil it serves.
   */
  links: PlacedLink[];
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
   * Degrees it is turned clockwise. Connectors are turned to
   * fit, and a probe is turned 180 to point up to a tag above
   * it. Parts are never turned.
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

  /**
   * Whether it is drawn mirrored, left for right, as a fan is in
   * a duct whose air runs right to left, so it faces the way the
   * air goes and turns that way too. What runs through it then
   * runs the way it is drawn, so it needs no `reverse`. A tile
   * with text is never flipped, as its text would be mirrored.
   */
  flip?: boolean;

  /** Text for its `label` layer, such as the space's name. */
  label?: string;

  /**
   * Whether it is the asset the schematic is of, drawn among
   * others, as a boiler is in its plant. It is drawn on a box
   * just larger than its cells.
   */
  mark?: boolean;

  /**
   * Ids of points any one of which turns it on, for a tile
   * driven by several assets, such as a pipe whose water flows
   * while any of its pumps runs. It has no main point then.
   */
  runs?: string[];

  /**
   * Ids of points by slot, for a tile whose `flow` layers flow
   * apart, such as a tee whose arms go to pumps that run apart:
   * each layer `flow-{slot}` flows while any one of its points'
   * equipment runs, whatever the rest of the tile does.
   */
  flows?: Record<string, string[]>;

  /**
   * Slots of its `flow` layers whose water runs against the way
   * they are drawn, as `reverse` says for a whole tile, such as
   * the arm of a tee that water comes up into.
   */
  against?: string[];

  /**
   * Name of the icon before the text of its `label` layer, such
   * as "door" for a room.
   */
  labelIcon?: string;

  /**
   * Ids of the assets it stands for, such as everything a loop
   * serves, which a page can list from its `label` layer. Its
   * label is then followed by a chevron, to say so.
   */
  assetIds?: string[];

  /**
   * Id of the point that fills each of its slots. A layer with
   * no slot in its name, such as `val`, takes the "main" slot.
   * A layer named `val-sp` takes the "sp" slot. The "air" slot
   * is the temperature of the air flowing through it, which
   * colours its `flow` layer.
   */
  slots: Record<string, string>;
}

/** A value tag: a point's name and value, beside its tile. */
export interface PlacedTag {
  /**
   * Column of the cell it is centred in, or starts at, if it
   * keeps to its left edge. It may be half way between two, such
   * as 4.5, to centre it on a length of duct.
   */
  col: number;

  /** Row of the cell it is centred in. */
  row: number;

  /**
   * Id of the point whose value it shows; none for a tag that
   * is only a name, such as a pump's with no speed.
   */
  pointId?: string;

  /** Caption above its value: "Damper", or an asset's name. */
  label: string;

  /**
   * Id of the asset it names, such as a pump in a plant, whose
   * page its caption links to.
   */
  assetId?: string;

  /** Whether it names the asset the schematic is of. */
  mark?: boolean;

  /**
   * Edge of its cell it keeps to: "bottom" for a tag above the
   * tile it belongs to, "top" for one below, and "left" for one
   * beside it, on its right, centred top to bottom in its row.
   * Text is always drawn at the page's size, however large the
   * schematic, so a tag grows away from its tile, never toward
   * it.
   */
  align: "top" | "bottom" | "left";

  /**
   * Cells the layout keeps for its text, centred on it, if it
   * keeps any, such as for a part's tag, so the next is far
   * enough away.
   */
  cells?: number;
}

/**
 * A link to what feeds this asset, where it joins it: the asset
 * that feeds it air, or a loop of water it takes.
 */
export interface PlacedLink {
  /**
   * Id of the asset it goes to: what feeds air, what air goes on
   * to, as at a return duct's outlet, or what makes a loop's
   * water, such as its boiler, the first by name if several do.
   * None if that isn't known.
   */
  assetId?: string;

  /**
   * Id of the system it goes to instead, if a page has one for
   * systems: a system of water, or outside air.
   */
  systemId?: string;

  /** Its name, which it shows: "AHU-1" or "Hot Water". */
  label: string;

  /** What it carries to or from this one: "air" or "water". */
  feeds: "air" | "water";

  /**
   * Column of the cell it joins: the inlet or outlet's, which an
   * air link ends just before, or the coil's, which a water
   * link's line comes down from.
   */
  col: number;

  /** Row of the cell it joins. */
  row: number;

  /**
   * Column a water link's name is centred under, which may be
   * beside its coil's, so links under one coil don't crowd.
   */
  labelCol: number;

  /**
   * Tone of what it carries, such as "hot" for hot water, which
   * its line and icon take while it runs.
   */
  tone?: SchematicTone;

  /**
   * Ids of the points that say whether each asset feeding its
   * water runs, such as each pump's status. The water flows
   * while any one of them runs.
   */
  pointIds: string[];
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

  // What it does: running, for a part with no air or water of
  // its own to take the colour of, as on a board, where a fan or
  // pump takes its air's or water's; or heating or cooling, as a
  // coil does.
  "run", "heat", "cool",
] as const;

/** Name of a tone, such as "supply" or "heat". */
export type SchematicTone = typeof SCHEMATIC_TONES[number];

//////////////////////////////////////////////////////////////////////////
// State
//////////////////////////////////////////////////////////////////////////

/**
 * Return true if value `val` of point `p` means on, which is
 * the state a tile takes from its main point: true, a number
 * above zero, or a state not named as off. So "On" and
 * "Cooling" are on, while "Off", "Stopped", and "Not Present"
 * are not.
 */
export function isOn(p: Point, val: PointVal["val"]): boolean {
  if (typeof val !== "number") return false;
  const state = p.enumStates?.find((s) => s.val === val);
  if (state !== undefined) return !OFF_STATES.includes(state.name.trim().toLowerCase());
  return val > 0;
}

/** Names of states that mean off, in lower case. */
const OFF_STATES = [
  "off", "stop", "stopped", "disabled", "inactive", "idle", "closed", "normal", "none", "not present",
];

//////////////////////////////////////////////////////////////////////////
// Air temperature
//////////////////////////////////////////////////////////////////////////

/**
 * Return how warm air at `celsius` degrees is, from 0 for cold
 * to 1 for hot, which colours the airflow it is in: blue at
 * `AIR_TEMPS.cold` and below, neutral at `AIR_TEMPS.mild`, and
 * red at `AIR_TEMPS.hot` and above, blending between them. It
 * is the air's own temperature, not how far it is from any
 * setpoint, so air of one temperature always looks the same.
 */
export function airWarmth(celsius: number): number {
  const { cold, mild, hot } = AIR_TEMPS;
  const t = celsius < mild ? (celsius - cold) / (mild - cold) / 2 : 0.5 + (celsius - mild) / (hot - mild) / 2;
  return Math.round(Math.min(1, Math.max(0, t)) * 100) / 100;
}

/**
 * Air temperatures, in °C, that the airflow's colour scale
 * stops at: cold supply air, air as warm as a room, and hot
 * air from a heating coil.
 */
export const AIR_TEMPS = { cold: 12, mild: 21, hot: 32 } as const;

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

  /**
   * How warm the air flowing through it is, from 0 for cold to 1
   * for hot, as `airWarmth` returns, which colours its `flow`
   * layer. Without one, its flow takes its tone's colour.
   */
  air?: number;

  /** Text for its `val` layers, by slot: "main" or "sp". */
  vals?: Record<string, string>;
}

/** Options for `drawSchematic`. */
export interface DrawOpts {
  /** Name of what it shows, for screen readers: "VAV 1-01". */
  label?: string;

  /** Return how a placed tile looks, if not off and empty. */
  look?: (placed: PlacedTile) => TileLook | undefined;

  /** Return the value a tag shows, such as "38 %", if any. */
  tagVal?: (tag: PlacedTag) => string | undefined;

  /**
   * Return the URL a link to an asset goes to. Without one,
   * links to assets are drawn as names only.
   */
  linkHref?: (assetId: string) => string | undefined;

  /**
   * Return the URL a link to a system goes to. Without one, it
   * goes to its asset, as `linkHref` says.
   */
  systemHref?: (systemId: string) => string | undefined;
}

/**
 * Return the SVG markup for `schematic`, drawn with `tiles`.
 *
 * Each placed tile becomes a group marked with its tile name,
 * tone, and state, so CSS can colour and animate it. The id of
 * the point behind its state is written onto the group as
 * `data-point`, and so is the point behind each role layer, so
 * the live schematic can find what to update as values change.
 * The points that make a tile, or one of its `flow` layers,
 * flow are written as `data-points`, and the assets it stands
 * for as `data-assets`. Placeholder text in a tile's `val` and
 * `label` layers is never shown.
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
    ...schematic.tags.map((t) => drawTag(t, opts.tagVal?.(t),
      t.assetId === undefined ? undefined : opts.linkHref?.(t.assetId))),
    ...schematic.links.map((l) => drawLink(l,
      (l.systemId === undefined ? undefined : opts.systemHref?.(l.systemId))
        ?? (l.assetId === undefined ? undefined : opts.linkHref?.(l.assetId)))),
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

  // Turn the tile about its centre, and mirror it if flipped,
  // then put its top left corner on its cell.
  const [x, y] = [placed.col * TILE_CELL, placed.row * TILE_CELL];
  const transform = placed.turn === 0 && !placed.flip ? `translate(${x} ${y})`
    : `translate(${x + cols * TILE_CELL / 2} ${y + rows * TILE_CELL / 2})`
      + `${placed.turn === 0 ? "" : ` rotate(${placed.turn})`}${placed.flip ? " scale(-1 1)" : ""}`
      + ` translate(${-tile.cols * TILE_CELL / 2} ${-tile.rows * TILE_CELL / 2})`;

  const attrs = [
    `data-tile="${esc(tile.name)}"`,
    `data-state="${look.state ?? "off"}"`,
    placed.tone === undefined ? "" : `data-tone="${placed.tone}"`,
    placed.turn === 0 ? "" : `data-turn="${placed.turn}"`,
    placed.reverse ? "data-reverse" : "",
    placed.flip ? "data-flip" : "",
    look.alarm ? "data-alarm" : "",
    placed.slots.main === undefined ? "" : `data-point="${esc(placed.slots.main)}"`,
    placed.runs === undefined || placed.runs.length === 0 ? "" : `data-points="${esc(placed.runs.join(" "))}"`,
    placed.mark ? "data-mark" : "",
    placed.assetIds === undefined || placed.assetIds.length === 0 ? ""
      : `data-assets="${esc(placed.assetIds.join(" "))}"`,
    placed.slots.air === undefined ? "" : `data-air="${esc(placed.slots.air)}"`,
    look.air === undefined ? "" : "data-temp",
    style(look),
    `transform="${transform}"`,
  ];
  const mark = placed.mark ? `<rect class="astra-schematic-mark" x="-3" y="-3" width="${tile.cols * TILE_CELL + 6}"`
    + ` height="${tile.rows * TILE_CELL + 6}" rx="8"/>` : "";
  return `<g ${attrs.filter((a) => a !== "").join(" ")}>${mark}${fillRoles(tile.svg, placed, look)}</g>`;
}

/** Return the style attribute for a tile looking like `look`. */
function style(look: TileLook): string {
  const props = [
    look.pct === undefined ? "" : `--pct: ${look.pct}`,
    look.air === undefined ? "" : `--t: ${look.air}`,
  ].filter((p) => p !== "");
  return props.length === 0 ? "" : `style="${props.join("; ")}"`;
}

/**
 * Return tile markup `svg` with the point of each role layer's
 * slot written onto it, and the text of its `val` and `label`
 * layers replaced. A `label` layer with an icon has it before
 * it, as a placeholder named by `data-icon`, which whoever
 * shows it fills, and places at the page's text size.
 */
function fillRoles(svg: string, placed: PlacedTile, look: TileLook): string {
  // The tile build writes `data-role`, then `data-slot`, as the
  // last attributes of a layer's tag. A text layer, <text> or
  // <tspan>, holds just its placeholder up to its closing tag.
  const layer = /<(\w+)([^>]*?) data-role="(\w+)"(?: data-slot="(\w+)")?(\/?)>(?:([^<]*)<\/\1>)?/g;
  return svg.replace(layer, (_, tag: string, rest: string, role: string, slot: string | undefined,
    close: string, placeholder: string | undefined) => {
    const point = role === "label" ? undefined : placed.slots[slot ?? "main"];
    const runs = role === "flow" && slot !== undefined ? placed.flows?.[slot] ?? [] : [];
    const open = `<${tag}${rest} data-role="${role}"${slot === undefined ? "" : ` data-slot="${slot}"`}`
      + `${point === undefined ? "" : ` data-point="${esc(point)}"`}`
      + `${runs.length === 0 ? "" : ` data-points="${esc(runs.join(" "))}"`}`
      + `${role === "flow" && slot !== undefined && placed.against?.includes(slot) ? " data-reverse" : ""}${close}>`;
    if (placeholder === undefined) return open;
    const text = role === "label" ? placed.label : role === "val" ? look.vals?.[slot ?? "main"] : undefined;
    const icon = role !== "label" || placed.labelIcon === undefined ? ""
      : `<svg class="astra-icon astra-schematic-label-icon" viewBox="0 0 24 24"`
        + ` data-icon="${esc(placed.labelIcon)}"/>`;
    const lists = role === "label" && (placed.assetIds?.length ?? 0) > 0;
    const border = lists ? `<rect class="astra-schematic-more-bg" rx="4"/>` : "";
    const more = lists
      ? `<svg class="astra-icon astra-schematic-more-icon" viewBox="0 0 24 24" data-icon="chevron-down"/>` : "";
    return `${icon}${border}${open}${esc(text ?? "")}</${tag}>${more}`;
  });
}

/**
 * Return the group for value tag `tag`, showing `val`, its
 * caption a link to `href` if given. Its caption and value are
 * spaced in `em`, from each other and from its tile, so they
 * keep together at the page's text size however large the
 * schematic is. A tag with no point is its caption alone, where
 * its value would be.
 */
function drawTag(tag: PlacedTag, val?: string, href?: string): string {
  const side = tag.align === "left";
  const x = side ? tag.col * TILE_CELL + 4 : (tag.col + 0.5) * TILE_CELL;
  const top = tag.align === "top";
  const y = side ? (tag.row + 0.5) * TILE_CELL : top ? tag.row * TILE_CELL + 2 : (tag.row + 1) * TILE_CELL - 4;
  const first = side ? (tag.pointId === undefined ? "0.35em" : "-0.3em")
    : top ? "1.35em" : tag.pointId === undefined ? "-0.5em" : "-1.75em";
  const name = `<tspan class="astra-schematic-tag-name" x="0" dy="${first}">${esc(tag.label)}</tspan>`;
  const attrs = [
    `class="astra-schematic-tag${side ? " is-beside" : ""}${tag.mark ? " is-mark" : ""}"`,
    tag.pointId === undefined ? "" : `data-point="${esc(tag.pointId)}"`,
    `transform="translate(${x} ${y})"`,
  ].filter((a) => a !== "");
  return `<g ${attrs.join(" ")}>`
    + `<text>${href === undefined ? name : `<a href="${esc(href)}" tabindex="-1">${name}</a>`}`
    + `${tag.pointId === undefined ? ""
      : `<tspan class="astra-schematic-tag-val" x="0" dy="1.25em">${esc(val ?? "")}</tspan>`}</text>`
    + `</g>`;
}

/**
 * Return the group for link `link`, going to `href` if given.
 *
 * An air link's name ends just before its inlet or outlet. A
 * water link hangs below its coil: a line down from the coil,
 * across to its name, and down to it. A link is marked with its
 * tone and its points, so it can show while its water flows.
 *
 * Its icon is a placeholder, named by `data-icon`, and its icon
 * and name are placed at the page's text size by whoever shows
 * it, as text sizes are only known there. The link is left out
 * of the tab order, as a page lists what feeds an asset apart.
 */
function drawLink(link: PlacedLink, href?: string): string {
  const name = `<rect class="astra-schematic-link-bg" rx="4"/>`
    + `<svg class="astra-icon astra-schematic-link-icon" viewBox="0 0 24 24"`
    + ` data-icon="${link.feeds === "air" ? "wind" : "droplet"}"/>`
    + `<text class="astra-schematic-link-name">${esc(link.label)}</text>`;
  const anchor = (x: number, y: number) => {
    const body = `<g class="astra-schematic-link-label" transform="translate(${x} ${y})">${name}</g>`;
    return href === undefined ? body : `<a href="${esc(href)}" tabindex="-1">${body}</a>`;
  };
  const group = (inner: string) => `<g class="astra-schematic-link" data-feeds="${link.feeds}"`
    + `${link.assetId === undefined ? "" : ` data-asset="${esc(link.assetId)}"`}`
    + `${link.tone === undefined ? "" : ` data-tone="${link.tone}"`}`
    + `${link.pointIds.length === 0 ? "" : ` data-points="${esc(link.pointIds.join(" "))}"`}>${inner}</g>`;
  if (link.feeds === "air") {
    return group(anchor(link.col * TILE_CELL - 4, (link.row + 0.5) * TILE_CELL));
  }
  const x = (link.col + 0.5) * TILE_CELL;
  const to = (link.labelCol + 0.5) * TILE_CELL;
  const top = link.row * TILE_CELL + 36;
  const across = (link.row + 1) * TILE_CELL + 12;
  return group(`<line class="astra-schematic-link-stem" x1="${x}" y1="${top}" x2="${x}" y2="${across}"/>`
    + `<g class="astra-schematic-link-drop">`
    + `<path class="astra-schematic-link-line" d="M${x} ${across} H${to} V${across + 8}"/>`
    + anchor(to, across + 12)
    + `</g>`);
}

/** Return `s` escaped for use in XML text or an attribute. */
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
