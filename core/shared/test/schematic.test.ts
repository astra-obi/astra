// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { airWarmth, drawSchematic, isOn, type PlacedTile, type Schematic } from "../src/internal/schematic.ts";
import type { Point } from "../src/model.ts";
import type { TileSet } from "../src/internal/tile.ts";

/** Tiles with just enough markup to see where layers end up. */
const TILES: TileSet = {
  duct: { name: "duct", cols: 1, rows: 1, roles: ["flow"],
    svg: `<rect class="fill-conduit"/><line class="stroke-state" data-role="flow"/>` },
  elbow: { name: "elbow", cols: 2, rows: 1, roles: [], svg: `<rect class="fill-conduit"/>` },
  tee: { name: "tee", cols: 1, rows: 1, roles: ["flow"],
    svg: `<line data-role="flow" data-slot="left"/><line data-role="flow" data-slot="down"/>` },
  loads: { name: "loads", cols: 4, rows: 1, roles: ["label"], svg: `<text data-role="label">AHU-1</text>` },
  space: { name: "space", cols: 6, rows: 1, roles: ["label", "val"],
    svg: `<text class="fill-label" data-role="label">Room 101</text>`
      + `<text class="fill-line" data-role="val">21.9 °C</text>`
      + `<text class="fill-label" data-role="val" data-slot="sp">Set 22.0 °C</text>` },
};

/** Return a schematic of `tiles` on a grid 6 by 3. */
function schematic(...tiles: PlacedTile[]): Schematic {
  return { title: "Test", cols: 6, rows: 3, tiles, tags: [], links: [] };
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

  test("mirrors a flipped tile about its centre, turned or not", () => {
    const flat = drawSchematic(schematic({ tile: "elbow", col: 1, row: 0, turn: 0, flip: true, slots: {} }), TILES);
    assert.match(flat, /data-flip/);
    assert.match(flat, /transform="translate\(80 20\) scale\(-1 1\) translate\(-40 -20\)"/);
    const turned = drawSchematic(schematic({ tile: "elbow", col: 1, row: 0, turn: 90, flip: true, slots: {} }), TILES);
    assert.match(turned, /transform="translate\(60 40\) rotate\(90\) scale\(-1 1\) translate\(-40 -20\)"/);
  });

  test("marks a tile with how it looks", () => {
    const svg = drawSchematic(schematic(
      { tile: "duct", col: 0, row: 0, turn: 180, reverse: true, slots: { main: "s.1.1", air: "s.1.5" } },
    ), TILES, { look: () => ({ state: "on", pct: 0.5, alarm: true, air: 0.8 }) });
    assert.match(svg, /data-state="on" data-turn="180" data-reverse data-alarm data-point="s.1.1"/);
    assert.match(svg, /data-air="s.1.5" data-temp style="--pct: 0.5; --t: 0.8"/);
  });

  test("writes the points that make each of a tile's flow layers flow on that layer, and which run against it", () => {
    const svg = drawSchematic(schematic(
      { tile: "tee", col: 0, row: 0, turn: 0, flows: { left: ["s.1.1", "s.2.1"], down: [] }, against: ["down"],
        slots: {} },
    ), TILES);
    assert.match(svg, /data-role="flow" data-slot="left" data-points="s.1.1 s.2.1"\/>/);
    assert.match(svg, /data-role="flow" data-slot="down" data-reverse\/>/);
  });

  test("marks a tile that stands for assets, with a chevron after its label", () => {
    const svg = drawSchematic(schematic(
      { tile: "loads", col: 0, row: 0, turn: 0, label: "AHU-1 and 1 more", assetIds: ["a.6", "a.7"], slots: {} },
    ), TILES);
    assert.match(svg, /data-assets="a.6 a.7"/);
    assert.match(svg, /AHU-1 and 1 more<\/text><svg class="astra-icon astra-schematic-more-icon" [^>]*data-icon="chevron-down"\/>/);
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

  test("puts a label's icon before it, as a placeholder", () => {
    const space: PlacedTile = { tile: "space", col: 0, row: 0, turn: 0, label: "Room 101", labelIcon: "door",
      slots: {} };
    assert.match(drawSchematic(schematic(space), TILES), new RegExp(
      `<svg class="astra-icon astra-schematic-label-icon" viewBox="0 0 24 24" data-icon="door"/>`
      + `<text class="fill-label" data-role="label">Room 101</text>`));
  });

  test("marks an if layer with its point only when its slot has one, so the CSS can hide it", () => {
    const tiles: TileSet = { ...TILES, pair: { name: "pair", cols: 1, rows: 1, roles: ["if", "val"],
      svg: `<g data-role="if" data-slot="sp"><text>Setpoint</text><text data-role="val" data-slot="sp">22</text></g>` } };
    const draw = (slots: Record<string, string>) =>
      drawSchematic(schematic({ tile: "pair", col: 0, row: 0, turn: 0, slots }), tiles);
    assert.match(draw({ sp: "s.1.8" }), /<g data-role="if" data-slot="sp" data-point="s.1.8">/);
    assert.match(draw({}), /<g data-role="if" data-slot="sp">/);
  });

  test("fills text layers that are tspans in a line", () => {
    const tiles: TileSet = { ...TILES, line: { name: "line", cols: 1, rows: 1, roles: ["val"],
      svg: `<text class="fill-label"><tspan data-role="val">21.9 °C</tspan><tspan> (</tspan>`
        + `<tspan data-role="val" data-slot="sp">22 °C</tspan><tspan> SP)</tspan></text>` } };
    const svg = drawSchematic(schematic({ tile: "line", col: 0, row: 0, turn: 0, slots: { main: "s.1.7" } }),
      tiles, { look: () => ({ vals: { main: "20.5 °C" } }) });
    assert.match(svg, /<text class="fill-label"><tspan data-role="val" data-point="s.1.7">20.5 °C<\/tspan>/);
    assert.match(svg, /<tspan> \(<\/tspan><tspan data-role="val" data-slot="sp"><\/tspan><tspan> SP\)<\/tspan>/);
  });

  test("draws a tag for each point, keeping to the edge of its cell nearest its tile", () => {
    const svg = drawSchematic({ ...schematic(), tags: [
      { col: 1, row: 0, pointId: "s.1.2", label: "Damper", align: "bottom" },
      { col: 1, row: 2, pointId: "s.1.3", label: "Airflow", align: "top" },
    ] }, TILES, { tagVal: (t) => t.pointId === "s.1.2" ? "38 %" : undefined });
    assert.match(svg, /<g class="astra-schematic-tag" data-point="s.1.2" transform="translate\(60 36\)">/);
    assert.match(svg, /<tspan class="astra-schematic-tag-name" x="0" dy="-1.75em">Damper<\/tspan>/);
    assert.match(svg, /<tspan class="astra-schematic-tag-val" x="0" dy="1.25em">38 %<\/tspan>/);
    assert.match(svg, /data-point="s.1.3" transform="translate\(60 82\)">/);
    assert.match(svg, /dy="1.35em">Airflow<\/tspan><tspan class="astra-schematic-tag-val" x="0" dy="1.25em"><\/tspan>/);
  });

  test("draws an air link ending just before its inlet, going to its page", () => {
    const svg = drawSchematic({ ...schematic(), links: [
      { assetId: "a.2", label: "AHU-1", feeds: "air", col: 0, row: 1, labelCol: 0, pointIds: [] },
    ] }, TILES, { linkHref: (id) => `/equip/${id}` });
    assert.match(svg, /<g class="astra-schematic-link" data-feeds="air" data-asset="a.2"><a href="\/equip\/a.2" tabindex="-1">/);
    assert.match(svg, /<g class="astra-schematic-link-label" transform="translate\(-4 60\)">/);
    assert.match(svg, /data-icon="wind"\/><text class="astra-schematic-link-name">AHU-1<\/text>/);
  });

  test("hangs a water link below its coil, across to its name, without a link if no page", () => {
    const svg = drawSchematic({ ...schematic(), links: [
      { assetId: "a.4", label: "Hot Water", feeds: "water", col: 2, row: 1, labelCol: 1, pointIds: [] },
    ] }, TILES);
    assert.match(svg, /<line class="astra-schematic-link-stem" x1="100" y1="76" x2="100" y2="92"\/>/);
    assert.match(svg, /<path class="astra-schematic-link-line" d="M100 92 H60 V100"\/>/);
    assert.match(svg, /<g class="astra-schematic-link-label" transform="translate\(60 104\)">/);
    assert.doesNotMatch(svg, /<a /);
  });

  test("marks a link with its tone and the points that say whether its water flows", () => {
    const svg = drawSchematic({ ...schematic(), links: [
      { assetId: "a.4", label: "Hot Water", feeds: "water", col: 2, row: 1, labelCol: 2, tone: "hot",
        pointIds: ["s.3.2", "s.5.1"] },
    ] }, TILES);
    assert.match(svg, /<g class="astra-schematic-link" data-feeds="water" data-asset="a.4" data-tone="hot" data-points="s.3.2 s.5.1">/);
  });

  test("draws a link that goes nowhere as its name only", () => {
    const svg = drawSchematic({ ...schematic(), links: [
      { label: "Hot Water", feeds: "water", col: 2, row: 1, labelCol: 2, pointIds: [] },
    ] }, TILES, { linkHref: (id) => `/equip/${id}` });
    assert.match(svg, /<g class="astra-schematic-link" data-feeds="water">/);
    assert.doesNotMatch(svg, /<a /);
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

describe("airWarmth", () => {
  test("runs from cold to hot by the air's own temperature", () => {
    assert.deepEqual([8, 12, 16.5, 21, 26.5, 32, 45].map(airWarmth), [0, 0, 0.25, 0.5, 0.75, 1, 1]);
  });
});

describe("isOn", () => {
  const point = (kind: Point["kind"], states?: string[]): Point => ({ id: "s.1.1", name: "Fan", type: "fan_run_sensor",
    addr: "", kind, writable: false, props: {}, enumStates: states?.map((name, i) => ({ name, val: i + 1 })) });

  test("a true, or a number above zero, is on", () => {
    assert.equal(isOn(point("bool"), 1), true);
    assert.equal(isOn(point("bool"), 0), false);
    assert.equal(isOn(point("num"), 38), true);
    assert.equal(isOn(point("num"), 0), false);
  });

  test("a state is on unless it is named as off, whatever its number", () => {
    const fan = point("enum", ["Off", "On", "Not Present"]);
    assert.deepEqual([1, 2, 3].map((v) => isOn(fan, v)), [false, true, false]);
    assert.equal(isOn(point("enum", ["Stopped", "Cooling"]), 2), true);
  });

  test("no value, or one in fault, is off", () => {
    assert.equal(isOn(point("num"), null), false);
    assert.equal(isOn(point("num"), "na"), false);
  });
});
