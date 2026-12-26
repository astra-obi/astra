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
    `<h2>Fan-powered VAV</h2>`,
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
      <g data-tile="${tile.name}" ${stateAttrs(state)}>${tile.svg}</g>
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
  const on = state === "on";
  const train = [
    "duct-end", "duct", "duct", "damper", "duct", "duct", "duct", "fan",
    "duct", "duct", "duct", "coil", "duct", "duct", "duct-end",
  ];
  const w = train.length * TILE_CELL;
  const h = 4 * TILE_CELL;
  const draw = (name: string, col: number, row: number, pct = 0) => {
    const tile = tiles[name];
    if (!tile) return "";
    const outlet = name === "duct-end" && col === train.length - 1;
    const turn = outlet ? ` rotate(180 ${TILE_CELL / 2} ${TILE_CELL / 2})` : "";
    return `<g data-tile="${name}" style="--pct: ${pct}" class="${outlet ? "outlet" : ""}"
      transform="translate(${col * TILE_CELL} ${row * TILE_CELL})${turn}">${tile.svg}</g>`;
  };
  const damper = on ? 38 : 0;
  const reheat = on ? 22 : 0;
  const lane = train.map((name, col) =>
    draw(name, col, 2, (name === "damper" ? damper : reheat) / 100));
  const tag = (col: number, above: boolean, label: string, value: string) =>
    `<g class="tag" transform="translate(${(col + 0.5) * TILE_CELL} ${above ? 51 : 135})">
      <text class="caption">${escapeXml(label)}</text>
      <text y="16">${escapeXml(value)}</text>
    </g>`;
  return `<p class="note">${on ? "Heating" : "Off"}</p>
  <svg class="tile vav" width="${w * SCALE}" viewBox="0 0 ${w} ${h}">
    <g data-state="${state}">
      ${draw("space", train.length - tiles.space.cols, 0)}
      ${lane.join("")}
      ${draw("probe", 1, 2)}${draw("probe", 13, 2)}
      ${tag(3, true, "Damper", damper + "%")}
      ${tag(7, true, "Fan speed", on ? "64%" : "Off")}
      ${tag(11, true, "Reheat", on ? reheat + "%" : "Off")}
      ${tag(1, false, "Inlet air", "13.1 °C")}
      ${tag(7, false, "Airflow", on ? "320 L/s" : "0 L/s")}
      ${tag(13, false, "Supply air", on ? "18.4 °C" : "—")}
    </g>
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
    --fan: #008675; --heat: #d45910;
    background: #fff; color: #111318;
    --line: #20334b; --body: #d6e0eb; --conduit: #e5edf6; --label: #52677f; --bg: #ffffff;
    --off: #94a9bf; --on: #087bc1; --warn: #b54708; --grid: #e5e7eb; --port: #e11d48;
  }
  .dark {
    --fan: #40d6ba; --heat: #ff984e;
    background: #111d2e; color: #e6e8eb;
    --line: #e0ebf8; --body: #2b4059; --conduit: #20344c; --label: #94a9bf; --bg: #111d2e;
    --off: #5b6470; --on: #51baff; --warn: #fdb022; --grid: #2b4059; --port: #fb7185;
  }
  h2 { font-size: 15px; font-weight: 600; margin: 32px 0 8px; }
  .note { font-size: 12px; color: var(--label); margin: 8px 0 4px; }
  .row { display: flex; gap: 16px; align-items: flex-start; padding: 8px 0; }
  .name { flex: none; width: 140px; font-weight: 500; font-size: 13px; }
  .name small { display: block; font-weight: 400; color: var(--label); margin-top: 2px; }
  svg.tile { display: block; overflow: visible; stroke-linecap: round; stroke-linejoin: round; }
  .cell { fill: none; stroke: var(--grid); stroke-width: 0.5; stroke-dasharray: 2 2; }
  .port { stroke: var(--port); stroke-width: 2; }
  .vav { max-width: 100%; }
  .tag { font-size: 14px; text-anchor: middle; fill: var(--line); font-weight: 600; }
  .caption { font-size: 12px; fill: var(--label); font-weight: 500; }
  .row { overflow-x: auto; }
  .row svg { flex: none; }
  @media (max-width: 1100px) { body { display: block; } }
  text { font-family: Inter, system-ui, sans-serif; }

  .fill-line { fill: var(--line); }       .stroke-line { stroke: var(--line); }
  .fill-body { fill: var(--body); }       .stroke-body { stroke: var(--body); }
  .fill-conduit { fill: var(--conduit); } .stroke-conduit { stroke: var(--conduit); }
  .fill-label { fill: var(--label); }     .stroke-label { stroke: var(--label); }
  .fill-bg { fill: var(--bg); }           .stroke-bg { stroke: var(--bg); }
  [data-state] { --state: var(--off); }
  [data-state="on"] { --state: var(--on); }
  [data-state="on"] [data-role="spin"] { --state: var(--fan); }
  [data-state="on"] [data-tile="coil"], [data-state="on"][data-tile="coil"] { --state: var(--heat); }
  .fill-state { fill: var(--state); }     .stroke-state { stroke: var(--state); }

  [data-role="flow"] { opacity: 0; }
  [data-state="on"] [data-role="flow"] { opacity: 1; animation: flow 1s linear infinite; }
  [data-state="on"] .outlet [data-role="flow"] {
    animation-name: outlet;
  }
  @keyframes outlet { from { stroke-dashoffset: 8; } to { stroke-dashoffset: 28; } }
  @keyframes flow { to { stroke-dashoffset: -20; } }
  [data-role="spin"] { transform-box: fill-box; transform-origin: center; }
  [data-state="on"] [data-role="spin"] { animation: spin 5s linear infinite; }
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
