// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Builds the preview page for tiles, so a designer can see them
// before Astra draws them. It shows a sample VAV, laid out and
// drawn the way the app does it, in a few states. Then it shows
// every tile off and on, with connectors in all four turns and
// their ports marked. An ext's tiles appear next to the ones
// they replace. Light and dark are shown side by side.
//
// The page uses the app's own tokens and schematic.css, so what
// it shows is what the app will show.
//

import { readFileSync } from "node:fs";
import {
  airWarmth, drawSchematic, type PlacedTile, type Schematic, type SchematicTone, type TileLook,
} from "@astra-obi/shared/internal/schematic";
import { BlockTileLayout } from "@astra-obi/shared/internal/tile-layout";
import { Proj } from "@astra-obi/shared/proj";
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

/** A point of the sample VAV, with its value in each state. */
interface SamplePoint {
  /** Name, which its tag shows. */
  name: string;

  /** Novant point type. */
  type: string;

  /** Its value while the VAV is heating, and while it is off. */
  on: string;
  off: string;

  /** Its value as a fraction while heating, if a percent. */
  pct?: number;

  /** Its props, such as `modifier`. */
  props?: Record<string, string>;
}

/** Points of the sample VAV, as one source's, ids "s.1.1" on. */
const SAMPLE_POINTS: SamplePoint[] = [
  { name: "Space temp", type: "zone_air_temp_sensor", on: "21.9 °C", off: "21.9 °C" },
  { name: "Space setpoint", type: "zone_air_temp_setpoint", on: "22.0 °C", off: "22.0 °C" },
  { name: "Inlet air", type: "inlet_air_temp_sensor", on: "13.1 °C", off: "13.1 °C" },
  { name: "Airflow", type: "discharge_air_flow_sensor", on: "320 L/s", off: "0 L/s" },
  { name: "Damper", type: "damper_sensor", on: "38 %", off: "0 %", pct: 0.38 },
  { name: "Fan", type: "fan_run_sensor", on: "On", off: "Off" },
  { name: "Fan alarm", type: "fan_run_sensor", on: "Normal", off: "Normal", props: { modifier: "alarm" } },
  { name: "Reheat", type: "hot_water_valve_sensor", on: "22 %", off: "0 %", pct: 0.22 },
  { name: "Discharge air", type: "discharge_air_temp_sensor", on: "32.3 °C", off: "13.4 °C" },
];

/** A project with just the sample VAV and the room it serves. */
const SAMPLE_PROJ = new Proj({
  meta: { id: 1, name: "Sample", version: "1", city: "", tz: "New_York", currency: "USD" },
  zones: [],
  spaces: [{ id: "sp.1", name: "Room 101", type: "room", parentZoneIds: [], containsAssetIds: [],
    fedByAssetIds: ["a.1"], props: {} }],
  assets: [{ id: "a.1", name: "VAV 1-01", type: "mech.vav", parentZoneIds: [], fedByAssetIds: [],
    sourceIds: ["s.1"], props: {} }],
  sources: [{ id: "s.1", name: "VAV 1-01", type: "bacnet", addr: "", enabled: true, bound: true,
    sourceMapId: "sm.1", parentAssetId: "a.1" }],
  sourceMaps: [{ id: "sm.1", name: "VAV", points: SAMPLE_POINTS.map((p, i) => ({
    id: i + 1, name: p.name, type: p.type, addr: "", kind: "num" as const, writable: false, props: p.props ?? {},
  })) }],
});

/** The sample VAV, laid out as the app lays it out. */
export const SAMPLE_VAV: Schematic = new BlockTileLayout().layout(SAMPLE_PROJ, SAMPLE_PROJ.asset("a.1")!)!;

/** A state to draw the sample VAV in. */
interface VavState {
  /** Caption above it. */
  name: string;

  /** Whether its points read their heating values. */
  on: boolean;

  /** Names of points with a fault, or whose alarm is on. */
  faults: string[];
}

/** States the sample VAV is drawn in. */
const VAV_STATES: VavState[] = [
  { name: "Off", on: false, faults: [] },
  { name: "Heating", on: true, faults: [] },
  { name: "Fan fault, with its alarm", on: false, faults: ["Fan", "Fan alarm"] },
];

/** Return the sample VAV drawn with `tiles`, in `state`. */
function vav(tiles: TileSet, state: VavState): string {
  const point = (id: string) => SAMPLE_POINTS[Number(id.split(".")[2]) - 1];
  const val = (id: string) => state.on ? point(id).on : point(id).off;
  const look = (p: PlacedTile): TileLook => {
    const main = p.slots.main;
    if (main === undefined) return {};
    const fault = state.faults.includes(point(main).name);
    return {
      state: fault && p.tile !== "alarm" ? "fault" : state.on ? "on" : "off",
      pct: state.on ? point(main).pct : undefined,
      alarm: fault,
      air: p.slots.air === undefined ? undefined : airWarmth(parseFloat(val(p.slots.air))),
      vals: Object.fromEntries(Object.entries(p.slots).map(([slot, id]) => [slot, val(id)])),
    };
  };
  const svg = drawSchematic(SAMPLE_VAV, tiles, {
    label: "VAV 1-01",
    look,
    tagVal: (t) => val(t.pointId),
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

/**
 * Pixels per SVG unit on the preview page. Text stays the page's
 * size, as it does in the app.
 */
const SCALE = 1.5;

/** Style of the page around the schematics. */
const PAGE_CSS = `
  body { margin: 0; display: flex; font-family: var(--astra-font); }
  .scheme {
    flex: 1; padding: 24px; min-width: 0;
    background: var(--astra-color-surface); color: var(--astra-color-fg);
    --grid: var(--astra-chart-grid); --port: light-dark(#e11d48, #fb7185);
  }
  .light { color-scheme: light; }
  .dark { color-scheme: dark; }
  h2 { font-size: 15px; font-weight: 600; margin: 32px 0 8px; }
  .note { font-size: 12px; color: var(--astra-color-fg-muted); margin: 16px 0 4px; }
  .vav { width: ${SAMPLE_VAV.cols * TILE_CELL * SCALE}px; max-width: 100%; }
  .vav .astra-schematic, .row .astra-schematic { --k: ${SCALE}; }
  .row { display: flex; gap: 16px; align-items: flex-start; padding: 8px 0; overflow-x: auto; }
  .row svg { flex: none; }
  .name { flex: none; width: 140px; font-weight: 500; font-size: 13px; }
  .name small { display: block; font-weight: 400; color: var(--astra-color-fg-muted); margin-top: 2px; }
  .cell { fill: none; stroke: var(--grid); stroke-width: 0.5; stroke-dasharray: 2 2; }
  .port { stroke: var(--port); stroke-width: 2; }
  @media (max-width: 1100px) { body { display: block; } }
`;
