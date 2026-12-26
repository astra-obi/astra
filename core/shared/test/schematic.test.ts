// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { drawSchematic, type PlacedTile, type Schematic } from "../src/internal/schematic.ts";
import type { TileSet } from "../src/internal/tile.ts";

/** Tiles with just enough markup to see where layers end up. */
const TILES: TileSet = {
  duct: { name: "duct", cols: 1, rows: 1, roles: ["flow"],
    svg: `<rect class="fill-conduit"/><line class="stroke-state" data-role="flow"/>` },
  elbow: { name: "elbow", cols: 2, rows: 1, roles: [], svg: `<rect class="fill-conduit"/>` },
  space: { name: "space", cols: 6, rows: 1, roles: ["label", "val"],
    svg: `<text class="fill-label" data-role="label">Room 101</text>`
      + `<text class="fill-line" data-role="val">21.9 °C</text>`
      + `<text class="fill-label" data-role="val" data-slot="sp">Set 22.0 °C</text>` },
};

/** Return a schematic of `tiles` on a grid 6 by 3. */
function schematic(...tiles: PlacedTile[]): Schematic {
  return { cols: 6, rows: 3, tiles, tags: [] };
}

describe("drawSchematic", () => {
  test("puts each tile on its cell, marked with its name, tone, and point", () => {
    const svg = drawSchematic(schematic(
      { tile: "duct", col: 2, row: 1, turn: 0, tone: "supply", slots: { main: "s.1.1" } },
    ), TILES);
    assert.match(svg, /^<svg class="astra-schematic" viewBox="0 0 240 120" role="img">/);
    assert.match(svg, /<g data-tile="duct" data-state="off" data-tone="supply" data-point="s.1.1"/);
    assert.match(svg, /transform="translate\(80 40\)"/);
    assert.match(svg, /data-role="flow" data-point="s.1.1"\/>/);
  });

  test("turns a tile about its centre, keeping its top left on its cell", () => {
    const svg = drawSchematic(schematic(
      { tile: "elbow", col: 1, row: 0, turn: 90, slots: {} },
    ), TILES);
    assert.match(svg, /data-turn="90"/);
    assert.match(svg, /transform="translate\(60 40\) rotate\(90\) translate\(-40 -20\)"/);
  });

  test("marks a tile with how it looks", () => {
    const svg = drawSchematic(schematic(
      { tile: "duct", col: 0, row: 0, turn: 180, reverse: true, slots: { main: "s.1.1" } },
    ), TILES, { look: () => ({ state: "on", pct: 0.5, alarm: true }) });
    assert.match(svg, /data-state="on" data-turn="180" data-reverse data-alarm data-point="s.1.1" style="--pct: 0.5"/);
  });

  test("fills text layers from their slots, never showing placeholders", () => {
    const space: PlacedTile = { tile: "space", col: 0, row: 0, turn: 0, label: "Lumon <MDR>",
      slots: { main: "s.1.7", sp: "s.1.8" } };
    const empty = drawSchematic(schematic(space), TILES);
    assert.match(empty, /data-role="label">Lumon &lt;MDR&gt;<\/text>/);
    assert.match(empty, /data-role="val" data-point="s.1.7"><\/text>/);
    assert.match(empty, /data-role="val" data-slot="sp" data-point="s.1.8"><\/text>/);
    assert.doesNotMatch(empty, /21\.9|Room 101/);

    const full = drawSchematic(schematic(space), TILES, { look: () => ({ vals: { main: "20.5 °C" } }) });
    assert.match(full, /data-point="s.1.7">20.5 °C<\/text>/);
  });

  test("draws a tag for each point, centred in its cell", () => {
    const svg = drawSchematic({ ...schematic(), tags: [{ col: 1, row: 2, pointId: "s.1.2" }] }, TILES,
      { tagText: () => ({ name: "Damper", val: "38 %" }) });
    assert.match(svg, /<g class="astra-schematic-tag" data-point="s.1.2" transform="translate\(60 80\)">/);
    assert.match(svg, />Damper<\/text><text class="astra-schematic-tag-val" y="30">38 %<\/text>/);
  });

  test("rejects a tile it doesn't have, or one that doesn't fit", () => {
    assert.throws(() => drawSchematic(schematic({ tile: "fan", col: 0, row: 0, turn: 0, slots: {} }), TILES),
      /No tile named "fan"/);
    assert.throws(() => drawSchematic(schematic({ tile: "elbow", col: 5, row: 0, turn: 0, slots: {} }), TILES),
      /doesn't fit/);
    assert.throws(() => drawSchematic(schematic({ tile: "elbow", col: 0, row: 2, turn: 90, slots: {} }), TILES),
      /doesn't fit/);
  });
});
