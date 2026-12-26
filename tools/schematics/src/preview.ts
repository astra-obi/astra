// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Builds the preview page for tiles, so a designer can see them
// before Astra draws them. It shows a sample VAV, drawn the way
// the app draws it, in a few states. Then it shows every tile
// off and on, with connectors in all four turns and their ports
// marked. An ext's tiles appear next to the ones they replace.
// Light and dark are shown side by side.
//
// The page uses the app's own tokens and schematic.css, so what
// it shows is what the app will show.
//

import { readFileSync } from "node:fs";
import {
  drawSchematic, type PlacedTile, type Schematic, type SchematicTone, type TileLook,
} from "@astra-obi/shared/internal/schematic";
import { TILE_CELL, TILE_SPECS, type Tile, type TileSet, type TileSpec } from "@astra-obi/shared/internal/tile";
import { escapeXml } from "../../icons/src/xml.ts";
import { PATHS } from "./build.ts";

//////////////////////////////////////////////////////////////////////////
// previewHtml
//////////////////////////////////////////////////////////////////////////

/**
 * Return the preview page for Astra's tiles `astra`. If `ext` is
 * given, its tiles are shown next to the ones they replace.
 */
export function previewHtml(astra: TileSet, ext?: { dir: string; tiles: TileSet }): string {
  const tiles = { ...astra, ...ext?.tiles };
  const body = [
    `<h2>Fan-powered VAV</h2>`,
    VAV_STATES.map((s) => vav(tiles, s)).join(""),
    ext === undefined ? "" : `<h2>The ext's tiles, beside Astra's</h2><p class="note">${escapeXml(ext.dir)}</p>`
      + Object.values(ext.tiles).map((t) => extRow(astra[t.name], t)).join(""),
    `<h2>Tiles</h2>`,
    TILE_SPECS.filter((s) => astra[s.name]).map((s) => tileRow(astra[s.name], s)).join(""),
  ].join("");
  const css = PATHS.css.map((p) => readFileSync(p, "utf8")).join("\n");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Schematic tiles</title>
<style>${css}</style>
<style>${PAGE_CSS}</style>
</head>
<body>
<div class="scheme light">${body}</div>
<div class="scheme dark">${body}</div>
</body>
</html>
`;
}

//////////////////////////////////////////////////////////////////////////
// Sample VAV
//////////////////////////////////////////////////////////////////////////

/** Points of the sample VAV, with their values in each state. */
const POINTS: Record<string, { name: string; on: string; off: string; pct?: number }> = {
  "s.1.1": { name: "Airflow", on: "320 L/s", off: "0 L/s" },
  "s.1.2": { name: "Damper", on: "38 %", off: "0 %", pct: 0.38 },
  "s.1.3": { name: "Fan", on: "On", off: "Off" },
  "s.1.4": { name: "Reheat", on: "22 %", off: "0 %", pct: 0.22 },
  "s.1.5": { name: "Inlet air", on: "13.1 °C", off: "13.1 °C" },
  "s.1.6": { name: "Supply air", on: "18.4 °C", off: "13.4 °C" },
  "s.1.7": { name: "Space", on: "21.9 °C", off: "21.9 °C" },
  "s.1.8": { name: "Setpoint", on: "Set 22.0 °C", off: "Set 22.0 °C" },
};

/**
 * A fan-powered VAV with reheat, laid out by hand as the air
 * layout will lay it out. Each duct takes the airflow point, so
 * it shows air moving while there is any.
 */
export const SAMPLE_VAV: Schematic = {
  cols: 15,
  rows: 4,
  tiles: [
    { tile: "space", col: 9, row: 0, turn: 0, label: "Room 101", slots: { main: "s.1.7", sp: "s.1.8" } },
    ...lane([
      "duct-end", "duct", "duct", "damper", "duct", "duct", "duct", "fan",
      "duct", "duct", "duct", "coil", "duct", "duct", "duct-end",
    ]),
    { tile: "probe", col: 1, row: 2, turn: 0, slots: {} },
    { tile: "probe", col: 13, row: 2, turn: 0, slots: {} },
    { tile: "alarm", col: 7, row: 2, turn: 0, slots: { main: "s.1.3" } },
  ],
  tags: [
    { col: 3, row: 1, pointId: "s.1.2" },
    { col: 7, row: 1, pointId: "s.1.3" },
    { col: 11, row: 1, pointId: "s.1.4" },
    { col: 1, row: 3, pointId: "s.1.5" },
    { col: 7, row: 3, pointId: "s.1.1" },
    { col: 13, row: 3, pointId: "s.1.6" },
  ],
};

/** Return the tiles of the VAV's duct, in row 2. */
function lane(names: string[]): PlacedTile[] {
  const parts: Record<string, { tone: SchematicTone; point: string }> = {
    damper: { tone: "supply", point: "s.1.2" },
    fan: { tone: "run", point: "s.1.3" },
    coil: { tone: "heat", point: "s.1.4" },
  };
  return names.map((tile, col) => {
    const outlet = tile === "duct-end" && col === names.length - 1;
    const part = parts[tile];
    return {
      tile, col, row: 2, turn: outlet ? 180 : 0, tone: part?.tone ?? "supply",
      ...outlet ? { reverse: true } : {},
      slots: { main: part?.point ?? "s.1.1" },
    };
  });
}

/** A state to draw the sample VAV in. */
interface VavState {
  /** Caption above it. */
  name: string;

  /** Whether its points read their on values. */
  on: boolean;

  /** Ids of points with a fault. */
  faults: string[];
}

/** States the sample VAV is drawn in. */
const VAV_STATES: VavState[] = [
  { name: "Off", on: false, faults: [] },
  { name: "Heating", on: true, faults: [] },
  { name: "Fan fault, with its alarm", on: false, faults: ["s.1.3"] },
];

/** Return the sample VAV drawn with `tiles`, in `state`. */
function vav(tiles: TileSet, state: VavState): string {
  const val = (id: string) => state.on ? POINTS[id].on : POINTS[id].off;
  const look = (p: PlacedTile): TileLook => {
    const main = p.slots.main;
    if (main === undefined) return {};
    const fault = state.faults.includes(main);
    return {
      state: fault ? "fault" : state.on ? "on" : "off",
      pct: state.on ? POINTS[main].pct : undefined,
      alarm: fault,
      vals: Object.fromEntries(Object.entries(p.slots).map(([slot, id]) => [slot, val(id)])),
    };
  };
  const svg = drawSchematic(SAMPLE_VAV, tiles, {
    label: "VAV 1-01",
    look,
    tagText: (t) => ({ name: POINTS[t.pointId].name, val: val(t.pointId) }),
  });
  return `<p class="note">${escapeXml(state.name)}</p><div class="vav">${svg}</div>`;
}

//////////////////////////////////////////////////////////////////////////
// Tiles
//////////////////////////////////////////////////////////////////////////

/** Tones the tile rows show each tile in while on. */
const TONES: Record<string, SchematicTone> = { fan: "run", coil: "heat" };

/** Return a row showing `tile` in each state and turn. */
function tileRow(tile: Tile, spec: TileSpec): string {
  const turns = spec.kind === "connector" ? [90, 180, 270] : [];
  return `<div class="row">
    <div class="name">
      ${escapeXml(spec.name)}
      <small>${escapeXml(spec.desc)}<br>${spec.kind}, ${spec.cols} x ${spec.rows}</small>
    </div>
    ${tileSvg(tile, spec, "off")}
    ${tileSvg(tile, spec, "on")}
    ${turns.map((t) => tileSvg(tile, spec, "on", t)).join("")}
  </div>`;
}

/** Return a row with Astra's tile `astra` next to `ext`. */
function extRow(astra: Tile, ext: Tile): string {
  const spec = TILE_SPECS.find((s) => s.name === ext.name)!;
  return `<div class="row">
    <div class="name">${escapeXml(ext.name)}</div>
    ${tileSvg(astra, spec, "on")}
    ${tileSvg(ext, spec, "on")}
  </div>`;
}

/**
 * Return `tile` drawn over its grid cells, in state `state` and
 * turned `turn` degrees, with its ports marked. It is drawn with
 * its placeholder text, to show the design.
 */
function tileSvg(tile: Tile, spec: TileSpec, state: "on" | "off", turn = 0): string {
  const w = tile.cols * TILE_CELL;
  const h = tile.rows * TILE_CELL;
  const pad = 8;
  const cells: string[] = [];
  for (let c = 0; c < tile.cols; c++) {
    for (let r = 0; r < tile.rows; r++) {
      const [x, y] = [c * TILE_CELL, r * TILE_CELL];
      cells.push(`<rect class="cell" x="${x}" y="${y}" width="${TILE_CELL}" height="${TILE_CELL}"/>`);
    }
  }
  const ports = spec.ports.map((p) => {
    const at = p.at * TILE_CELL + TILE_CELL / 2;
    const [x1, y1, x2, y2] = p.side === "left" ? [0, at, -6, at]
      : p.side === "right" ? [w, at, w + 6, at]
      : p.side === "top" ? [at, 0, at, -6]
      : [at, h, at, h + 6];
    return `<line class="port" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  });
  const tone = spec.kind === "overlay" ? "" : `data-tone="${TONES[tile.name] ?? "supply"}"`;
  const on = state === "on" ? `data-alarm style="--pct: 0.6"` : "";
  return `<svg class="astra-schematic tile" width="${(w + 2 * pad) * SCALE}" height="${(h + 2 * pad) * SCALE}"
    viewBox="${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}">
    <g transform="rotate(${turn} ${w / 2} ${h / 2})">
      ${cells.join("")}
      <g data-tile="${tile.name}" data-state="${state}" ${tone} ${on}>${tile.svg}</g>
      ${ports.join("")}
    </g>
  </svg>`;
}

//////////////////////////////////////////////////////////////////////////
// Style
//////////////////////////////////////////////////////////////////////////

/** Pixels per SVG unit on the preview page. */
const SCALE = 1.5;

/** Style of the page around the schematics. */
const PAGE_CSS = `
  body { margin: 0; display: flex; font-family: var(--astra-font); }
  .scheme {
    flex: 1; padding: 24px; min-width: 0;
    background: var(--astra-color-bg); color: var(--astra-color-fg);
    --grid: var(--astra-chart-grid); --port: light-dark(#e11d48, #fb7185);
  }
  .light { color-scheme: light; }
  .dark { color-scheme: dark; }
  h2 { font-size: 15px; font-weight: 600; margin: 32px 0 8px; }
  .note { font-size: 12px; color: var(--astra-color-fg-muted); margin: 16px 0 4px; }
  .vav { max-width: ${SAMPLE_VAV.cols * TILE_CELL * SCALE}px; }
  .row { display: flex; gap: 16px; align-items: flex-start; padding: 8px 0; overflow-x: auto; }
  .row svg { flex: none; }
  .name { flex: none; width: 140px; font-weight: 500; font-size: 13px; }
  .name small { display: block; font-weight: 400; color: var(--astra-color-fg-muted); margin-top: 2px; }
  .cell { fill: none; stroke: var(--grid); stroke-width: 0.5; stroke-dasharray: 2 2; }
  .port { stroke: var(--port); stroke-width: 2; }
  @media (max-width: 1100px) { body { display: block; } }
`;
