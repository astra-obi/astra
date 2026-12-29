// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Builds the preview page for tiles, so a designer can see them
// before Astra draws them. It shows a sample VAV, AHU, board,
// and plant, laid out and drawn the way the app does it, in a
// few states. Then it shows every tile off and on, with
// connectors in all four turns and their ports marked. An ext's
// tiles appear next to the ones they replace. Light and dark
// are shown side by side.
//
// The page uses the app's own tokens and schematic.css, so what
// it shows is what the app will show.
//

import { readFileSync } from "node:fs";
import {
  airWarmth, drawSchematic, type PlacedTile, type Schematic, type SchematicTone, type TileLook,
} from "@astra-obi/shared/internal/schematic";
import { BlockTileLayout } from "@astra-obi/shared/internal/tile-layout";
import type { System } from "@astra-obi/shared/model";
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
    SAMPLES.map((sample) => `<h2>${escapeXml(sample.title)}</h2>`
      + sample.states.map((s) => drawSample(tiles, sample, s)).join("")).join(""),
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
// Samples
//////////////////////////////////////////////////////////////////////////

/** An asset the preview draws, as the app lays it out. */
interface Sample {
  /** Heading above it. */
  title: string;

  /** Its Novant type. */
  type: string;

  /** Its points, as one source's, ids "s.1.1" on. */
  points: SamplePoint[];

  /**
   * Other assets of its project, such as the rest of its plant,
   * each with its own source of the same points, so their
   * values are the sample's.
   */
  others?: SampleAsset[];

  /** The system of water it is in, if any, as "sys.1". */
  system?: Pick<System, "name" | "assetIds" | "props">;

  /** States it is drawn in. */
  states: SampleState[];
}

/** A point of a sample, with its value in each state. */
interface SamplePoint {
  /** Name, which its tag shows. */
  name: string;

  /** Novant point type. */
  type: string;

  /** Its value while running, and while off. */
  on: string;
  off: string;

  /** Its value as a fraction while running, if a percent. */
  pct?: number;

  /** Its props, such as `modifier`. */
  props?: Record<string, string>;

  /** Its kind, if not a number. */
  kind?: "bool";

  /** Its unit, which picks a board's tile for it. */
  unit?: string;
}

/** Another asset of a sample's project. */
interface SampleAsset {
  /** Its name. */
  name: string;

  /** Its Novant type. */
  type: string;

  /**
   * Ids of the assets that feed it: "a.1" for the sample, "a.2"
   * on for the others, in order.
   */
  fedBy: string[];
}

/** A state to draw a sample in. */
interface SampleState {
  /** Caption above it. */
  name: string;

  /** Whether its points read their running values. */
  on: boolean;

  /** Names of points with a fault, or whose alarm is on. */
  faults: string[];
}

/** The samples, in the order the page shows them. */
const SAMPLES: Sample[] = [
  {
    title: "Fan-powered VAV",
    type: "mech.vav",
    points: [
      { name: "Space temp", type: "zone_air_temp_sensor", on: "21.9 °C", off: "21.9 °C" },
      { name: "Space setpoint", type: "zone_air_temp_setpoint", on: "22.0 °C", off: "22.0 °C" },
      { name: "Inlet air", type: "inlet_air_temp_sensor", on: "13.1 °C", off: "13.1 °C" },
      { name: "Airflow", type: "discharge_air_flow_sensor", on: "320 L/s", off: "0 L/s" },
      { name: "Damper", type: "damper_sensor", on: "38 %", off: "0 %", pct: 0.38 },
      { name: "Fan", type: "fan_run_sensor", on: "On", off: "Off" },
      { name: "Fan alarm", type: "fan_run_sensor", on: "Normal", off: "Normal", props: { modifier: "alarm" } },
      { name: "Reheat", type: "hot_water_valve_sensor", on: "22 %", off: "0 %", pct: 0.22 },
      { name: "Discharge air", type: "discharge_air_temp_sensor", on: "32.3 °C", off: "13.4 °C" },
    ],
    states: [
      { name: "Off", on: false, faults: [] },
      { name: "Heating", on: true, faults: [] },
      { name: "Fan fault, with its alarm", on: false, faults: ["Fan", "Fan alarm"] },
    ],
  },
  {
    title: "AHU with return fan",
    type: "mech.ahu",
    points: [
      { name: "Outside air", type: "outside_air_temp_sensor", on: "2.0 °C", off: "2.0 °C" },
      { name: "Outside damper", type: "outside_damper_cmd", on: "20 %", off: "0 %", pct: 0.2 },
      { name: "Return damper", type: "return_damper_cmd", on: "80 %", off: "0 %", pct: 0.8 },
      { name: "Exhaust damper", type: "exhaust_damper_cmd", on: "20 %", off: "0 %", pct: 0.2 },
      { name: "Mixed air", type: "mixed_air_temp_sensor", on: "16.1 °C", off: "19.5 °C" },
      { name: "Return air", type: "return_air_temp_sensor", on: "22.4 °C", off: "20.8 °C" },
      { name: "Filter", type: "filter_pressure_sensor", on: "0.42 inH₂O", off: "0 inH₂O" },
      { name: "Filter alarm", type: "filter_sensor", on: "Normal", off: "Normal", props: { modifier: "alarm" } },
      { name: "Preheat", type: "preheat_valve_cmd", on: "35 %", off: "0 %", pct: 0.35 },
      { name: "Cooling", type: "chilled_water_valve_cmd", on: "0 %", off: "0 %", pct: 0 },
      { name: "Supply fan", type: "discharge_fan_run_sensor", on: "On", off: "Off" },
      { name: "Supply fan speed", type: "discharge_fan_speed_cmd", on: "72 %", off: "0 %", pct: 0.72 },
      { name: "Return fan", type: "return_fan_run_cmd", on: "On", off: "Off" },
      { name: "Return fan speed", type: "return_fan_speed_cmd", on: "65 %", off: "0 %", pct: 0.65 },
      { name: "Discharge air", type: "discharge_air_temp_sensor", on: "13.0 °C", off: "19.0 °C" },
      { name: "Duct static", type: "discharge_air_pressure_sensor", on: "1.2 inH₂O", off: "0 inH₂O" },
    ],
    states: [
      { name: "Off", on: false, faults: [] },
      { name: "Running, at minimum outside air", on: true, faults: [] },
      { name: "Dirty filter alarm", on: true, faults: ["Filter alarm"] },
    ],
  },
  {
    title: "Heat pump, on a board",
    type: "mech.hp",
    points: [
      { name: "Enable", type: "enable_cmd", kind: "bool", on: "On", off: "Off" },
      { name: "Status", type: "run_sensor", kind: "bool", on: "On", off: "Off" },
      { name: "Space Temp", type: "zone_air_temp_sensor", unit: "°F", on: "71.8 °F", off: "68.1 °F" },
      { name: "Discharge Air", type: "discharge_air_temp_sensor", unit: "°F", on: "94.6 °F", off: "68.3 °F" },
      { name: "Compressor", type: "compressor_run_sensor", kind: "bool", on: "On", off: "Off" },
      { name: "Fan Speed", type: "fan_speed_cmd", unit: "%", on: "62 %", off: "0 %", pct: 0.62 },
      { name: "Alarm", type: "alarm_sensor", kind: "bool", on: "Off", off: "Off" },
    ],
    states: [
      { name: "Off", on: false, faults: [] },
      { name: "Running", on: true, faults: [] },
      { name: "Alarm", on: true, faults: ["Alarm"] },
    ],
  },
  {
    title: "Hot Water",
    type: "mech.boiler",
    points: [
      { name: "Boiler Status", type: "run_sensor", kind: "bool", on: "On", off: "Off" },
      { name: "Firing Rate", type: "load_sensor", unit: "%", on: "48 %", off: "0 %", pct: 0.48 },
      { name: "HW Supply Temp", type: "leaving_hot_water_temp_sensor", unit: "°F", on: "160.2 °F", off: "98.1 °F" },
      { name: "HW Return Temp", type: "entering_hot_water_temp_sensor", unit: "°F", on: "141.6 °F", off: "97.4 °F" },
      { name: "Pump Status", type: "pump_run_sensor", kind: "bool", on: "On", off: "Off" },
      { name: "Pump Speed", type: "pump_speed_cmd", unit: "%", on: "65 %", off: "0 %", pct: 0.65 },
      { name: "HW DP", type: "hot_water_diff_pressure_sensor", unit: "psi", on: "8.1 psi", off: "0 psi" },
      { name: "Alarm", type: "alarm_sensor", kind: "bool", on: "Off", off: "Off" },
    ],
    others: [
      { name: "HWP-1", type: "mech.pump", fedBy: ["a.1"] },
      { name: "HWP-2", type: "mech.pump", fedBy: ["a.1"] },
      { name: "AHU-1", type: "mech.ahu", fedBy: ["a.2", "a.3"] },
      { name: "VAV-1-01", type: "mech.vav", fedBy: ["a.2"] },
    ],
    system: { name: "Hot Water", props: { fluid_loop: "hot_water" }, assetIds: ["a.1", "a.2", "a.3"] },
    states: [
      { name: "Off", on: false, faults: [] },
      { name: "Running", on: true, faults: [] },
      { name: "Boiler alarm", on: true, faults: ["Alarm"] },
    ],
  },
];

/**
 * Return a project with `sample`, as asset "a.1", a room it
 * serves, and its other assets, "a.2" on.
 */
function sampleProj(sample: Sample): Proj {
  const others = sample.others ?? [];
  const inSystem = (id: string) => sample.system?.assetIds.includes(id) ? ["sys.1"] : [];
  return new Proj({
    meta: { id: 1, name: "Sample", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [],
    spaces: [{ id: "sp.1", name: "Room 101", type: "room", parentZoneIds: [], containsAssetIds: [],
      fedByAssetIds: ["a.1"], fedBySystemIds: [], props: {} }],
    systems: sample.system === undefined ? [] : [{ ...sample.system, id: "sys.1", type: "water",
      fedBySystemIds: [], feedsSystemIds: [], feedsSpaceIds: [] }],
    assets: [
      { id: "a.1", name: sample.title, type: sample.type,
        parentZoneIds: [], parentSystemIds: inSystem("a.1"), fedByAssetIds: [], fedBySystemIds: [],
        sourceIds: ["s.1"], props: {} },
      ...others.map((o, i) => ({ id: `a.${i + 2}`, name: o.name, type: o.type,
        parentZoneIds: [], parentSystemIds: inSystem(`a.${i + 2}`),
        fedByAssetIds: o.fedBy, fedBySystemIds: [], sourceIds: [`s.${i + 2}`], props: {} })),
    ],
    sources: [sample.title, ...others.map((o) => o.name)].map((name, i) => ({ id: `s.${i + 1}`, name,
      type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: "sm.1", parentAssetId: `a.${i + 1}` })),
    sourceMaps: [{ id: "sm.1", name: sample.title, points: sample.points.map((p, i) => ({
      id: i + 1, name: p.name, type: p.type, addr: "", kind: p.kind ?? "num", unit: p.unit, writable: false,
      props: p.props ?? {},
    })) }],
  });
}

/** Return `sample` laid out as the app lays it out. */
export function sampleSchematic(sample: Sample): Schematic {
  const proj = sampleProj(sample);
  return new BlockTileLayout().layout(proj, proj.asset("a.1")!)!;
}

/** Return `sample` drawn with `tiles`, in `state`. */
function drawSample(tiles: TileSet, sample: Sample, state: SampleState): string {
  const laid = sampleSchematic(sample);
  const point = (id: string) => sample.points[Number(id.split(".")[2]) - 1];
  const val = (id: string) => state.on ? point(id).on : point(id).off;
  const look = (p: PlacedTile): TileLook => {
    const main = p.slots.main ?? p.runs?.[0];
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
  const svg = drawSchematic(laid, tiles, {
    label: sample.title, look, tagVal: (t) => t.pointId === undefined ? undefined : val(t.pointId),
  });
  return `<p class="note">${escapeXml(state.name)}</p>`
    + `<div class="sample" data-type="${sample.type}" style="width: ${laid.cols * TILE_CELL * SCALE}px">${svg}</div>`;
}

//////////////////////////////////////////////////////////////////////////
// Tiles
//////////////////////////////////////////////////////////////////////////

/** Tones the tile rows show each tile in while on. */
const TONES: Record<string, SchematicTone> = {
  fan: "run", coil: "heat", "mixing-box": "return", device: "run", lamp: "run", gauge: "run", pump: "run",
  boiler: "hot", chiller: "chilled", cooler: "condenser",
  exchanger: "hot", heater: "hot", pipe: "hot", "pipe-elbow": "hot", "pipe-tee": "hot",
};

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
  .sample { max-width: 100%; }
  .sample .astra-schematic, .row .astra-schematic { --k: ${SCALE}; }
  .row { display: flex; gap: 16px; align-items: flex-start; padding: 8px 0; overflow-x: auto; }
  .row svg { flex: none; }
  .name { flex: none; width: 140px; font-weight: 500; font-size: 13px; }
  .name small { display: block; font-weight: 400; color: var(--astra-color-fg-muted); margin-top: 2px; }
  .cell { fill: none; stroke: var(--grid); stroke-width: 0.5; stroke-dasharray: 2 2; }
  .port { stroke: var(--port); stroke-width: 2; }
  @media (max-width: 1100px) { body { display: block; } }
`;
