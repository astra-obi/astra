// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Builds the preview page for tiles, so a designer can see them
// before Astra draws them. It shows every tile off and on, with
// connectors in all four rotations and ports marked, plus a VAV
// pieced together by hand to check how tiles join. An ext's
// tiles appear next to the ones they replace. Light and dark
// are shown side by side.
//
// The CSS here stands in for the real schematic.css, which the
// client will have once schematics are drawn in the app.
//

import { TILE_CELL, TILE_SPECS, type Tile, type TileSet, type TileSpec } from "@astra-obi/shared/internal/tile";
import { escapeXml } from "../../icons/src/xml.ts";

//////////////////////////////////////////////////////////////////////////
// previewHtml
//////////////////////////////////////////////////////////////////////////

/**
 * Return the preview page for Astra's tiles `astra`. If `ext` is
 * given, its tiles are shown next to the ones they replace.
 */
export function previewHtml(astra: TileSet, ext?: { dir: string; tiles: TileSet }): string {
  const body = [
    `<h2>A VAV, joined by hand</h2>`,
    vav(astra, "off"),
    vav(astra, "on"),
    ext === undefined ? "" : `<h2>The ext's tiles, beside Astra's</h2><p class="note">${escapeXml(ext.dir)}</p>`
      + Object.values(ext.tiles).map((t) => extRow(astra[t.name], t)).join(""),
    `<h2>Tiles</h2>`,
    TILE_SPECS.filter((s) => astra[s.name]).map((s) => tileRow(astra[s.name], s)).join(""),
  ].join("");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Schematic tiles</title>
<style>${CSS}</style>
</head>
<body>
<div class="scheme light">${body}</div>
<div class="scheme dark">${body}</div>
</body>
</html>
`;
}

/** Return a row showing `tile` in each state and rotation. */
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
 * rotated `turn` degrees, with its ports marked.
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
  return `<svg class="tile" width="${(w + 2 * pad) * SCALE}" height="${(h + 2 * pad) * SCALE}"
    viewBox="${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}">
    <g transform="rotate(${turn} ${w / 2} ${h / 2})">
      ${cells.join("")}
      <g ${stateAttrs(state)}>${tile.svg}</g>
      ${ports.join("")}
    </g>
  </svg>`;
}

/**
 * Return a VAV pieced together by hand from `tiles`, in state
 * `state`. It stands in for a layout until there is one, to
 * check that the tiles join cleanly.
 */
function vav(tiles: TileSet, state: "on" | "off"): string {
  const lane = 1;
  const train = ["duct-end", "duct", "damper", "duct", "coil", "fan", "duct"];
  const placed = [
    ...train.map((name, col) => ({ name, col, row: lane })),
    { name: "space", col: train.length, row: lane - 1 },
    { name: "probe", col: 1, row: lane },
    { name: "probe", col: 6, row: lane },
    { name: "alarm", col: 2, row: lane },
  ];
  const tags = [
    { col: 1, text: "13.1 °C" },
    { col: 2, text: "34 %" },
    { col: 4, text: "22 %" },
    { col: 6, text: "18.4 °C" },
  ];
  const cols = train.length + 3;
  const rows = 3;
  const w = cols * TILE_CELL;
  const h = rows * TILE_CELL;
  const drawn = placed.filter((p) => tiles[p.name]).map((p) =>
    `<g transform="translate(${p.col * TILE_CELL} ${p.row * TILE_CELL})">${tiles[p.name].svg}</g>`);
  const tagY = (lane - 1) * TILE_CELL + TILE_CELL / 2 + 4;
  const tagText = tags.map((t) =>
    `<text class="tag" x="${(t.col + 0.5) * TILE_CELL}" y="${tagY}">${escapeXml(t.text)}</text>`);
  return `<p class="note">${state === "on" ? "On, with an alarm on the damper" : "Off"}</p>
  <svg class="tile" width="${w * SCALE}" height="${h * SCALE}" viewBox="0 0 ${w} ${h}">
    <g ${stateAttrs(state)}>${drawn.join("")}${tagText.join("")}</g>
  </svg>`;
}

/** Return the attributes for `state`; on shows values at 60%. */
function stateAttrs(state: "on" | "off"): string {
  return state === "on" ? `data-state="on" data-alarm style="--pct: 0.6"` : `data-state="off" style="--pct: 0"`;
}

//////////////////////////////////////////////////////////////////////////
// Style
//////////////////////////////////////////////////////////////////////////

/** Pixels per SVG unit on the preview page. */
const SCALE = 1.5;

/** Page style, including swatch colours and role animations. */
const CSS = `
  body { margin: 0; display: flex; font-family: Inter, system-ui, sans-serif; }
  .scheme { flex: 1; padding: 24px; min-width: 0; }
  .light {
    background: #fff; color: #111318;
    --line: #2b2f37; --body: #e6e9ee; --conduit: #cfd6df; --label: #6b7280; --bg: #ffffff;
    --off: #9aa3ae; --on: #16a34a; --warn: #b54708; --grid: #e5e7eb; --port: #e11d48;
  }
  .dark {
    background: #0f1115; color: #e6e8eb;
    --line: #c4c8ce; --body: #1f242c; --conduit: #2c333d; --label: #9aa3ae; --bg: #0f1115;
    --off: #5b6470; --on: #34d399; --warn: #fdb022; --grid: #1f242c; --port: #fb7185;
  }
  h2 { font-size: 15px; font-weight: 600; margin: 32px 0 8px; }
  .note { font-size: 12px; color: var(--label); margin: 8px 0 4px; }
  .row { display: flex; gap: 16px; align-items: flex-start; padding: 8px 0; }
  .name { flex: none; width: 140px; font-weight: 500; font-size: 13px; }
  .name small { display: block; font-weight: 400; color: var(--label); margin-top: 2px; }
  svg.tile { display: block; overflow: visible; stroke-linecap: round; stroke-linejoin: round; }
  .cell { fill: none; stroke: var(--grid); stroke-width: 0.5; stroke-dasharray: 2 2; }
  .port { stroke: var(--port); stroke-width: 2; }
  .tag { font-size: 12px; text-anchor: middle; fill: var(--line); font-weight: 500; }
  text { font-family: Inter, system-ui, sans-serif; }

  .fill-line { fill: var(--line); }       .stroke-line { stroke: var(--line); }
  .fill-body { fill: var(--body); }       .stroke-body { stroke: var(--body); }
  .fill-conduit { fill: var(--conduit); } .stroke-conduit { stroke: var(--conduit); }
  .fill-label { fill: var(--label); }     .stroke-label { stroke: var(--label); }
  .fill-bg { fill: var(--bg); }           .stroke-bg { stroke: var(--bg); }
  [data-state] { --state: var(--off); }
  [data-state="on"] { --state: var(--on); }
  .fill-state { fill: var(--state); }     .stroke-state { stroke: var(--state); }

  [data-role="flow"] { opacity: 0; }
  [data-state="on"] [data-role="flow"] { opacity: 1; animation: flow 1s linear infinite; }
  @keyframes flow { to { stroke-dashoffset: -20; } }
  [data-role="spin"] { transform-box: fill-box; transform-origin: center; }
  [data-state="on"] [data-role="spin"] { animation: spin 1.5s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  [data-role="turn"] { transform-box: fill-box; transform-origin: center;
    transform: rotate(calc(var(--pct) * 90deg)); }
  [data-role="fill"] { transform-box: fill-box; transform-origin: bottom; transform: scaleY(var(--pct)); }
  [data-role="alarm"] { display: none; }
  [data-alarm] [data-role="alarm"] { display: inline; }
  [data-alarm] [data-role="alarm"] .fill-state { fill: var(--warn); }
  @media (prefers-reduced-motion: reduce) {
    [data-role] { animation: none !important; }
  }
`;
