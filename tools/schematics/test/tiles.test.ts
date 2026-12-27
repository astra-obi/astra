// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { TileSpec } from "@astra-obi/shared/internal/tile";
import { readTileSvg, TileError } from "../src/tiles.ts";

/** Spec for a 1 x 1 part with a blade that turns. */
const SPEC: TileSpec = {
  name: "damper", kind: "part", cols: 1, rows: 1,
  ports: [{ side: "left", at: 0, kind: "duct" }, { side: "right", at: 0, kind: "duct" }],
  roles: ["turn"], desc: "Damper",
};

/** Return an SVG file for a 1 x 1 tile containing `inner`. */
function svg(inner: string, viewBox = "0 0 40 40"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${inner}</svg>`;
}

/** A blade layer, which every tile of `SPEC` needs. */
const BLADE = `<line id="turn" x1="20" y1="10" x2="20" y2="30" stroke="#2b2f37" stroke-width="2"/>`;

/** Return the problems found in SVG `text`, if any. */
function problems(text: string, spec = SPEC): string[] {
  try {
    readTileSvg(text, spec);
    return [];
  } catch (err) {
    assert.ok(err instanceof TileError);
    return err.problems;
  }
}

describe("readTileSvg", () => {
  test("replaces colours with swatch classes and marks role layers", () => {
    const tile = readTileSvg(svg(`<rect id="Rectangle_1" x="0" y="8" width="40" height="24" fill="#CFD6DF"/>${BLADE}`), SPEC);
    assert.equal(tile.svg,
      `<rect x="0" y="8" width="40" height="24" class="fill-conduit"/>`
      + `<line x1="20" y1="10" x2="20" y2="30" stroke-width="2" class="stroke-line" data-role="turn"/>`);
    assert.deepEqual([tile.cols, tile.rows, tile.roles], [1, 1, ["turn"]]);
  });

  test("reads colours from style attributes and inherits them from groups", () => {
    const tile = readTileSvg(svg(`<g style="fill: #fff; stroke: #2b2f37"><circle cx="20" cy="20" r="4"/></g>${BLADE}`), SPEC);
    assert.match(tile.svg, /<g><circle cx="20" cy="20" r="4" class="fill-bg stroke-line"\/><\/g>/);
  });

  test("finds roles in Inkscape labels, slot suffixes, and numbered copies", () => {
    const tile = readTileSvg(svg(`${BLADE}
      <text inkscape:label="val-sp" x="20" y="20" font-size="12" fill="#6b7280">22 °C</text>
      <g id="spin_2" fill="#5b4bd6"><circle cx="20" cy="20" r="2"/></g>`), SPEC);
    assert.match(tile.svg, /data-role="val" data-slot="sp">22 °C<\/text>/);
    assert.match(tile.svg, /<g data-role="spin">/);
    assert.deepEqual(tile.roles, ["spin", "turn", "val"]);
  });

  test("keeps the words of text, unwrapping a tspan and dropping the font", () => {
    const tile = readTileSvg(svg(`${BLADE}<text font-family="Inter" font-size="13" fill="#2b2f37">`
      + `<tspan x="4" y="20">Room &amp; 1</tspan></text>`), SPEC);
    assert.match(tile.svg, /<text font-size="13" x="4" y="20" class="fill-line">Room &amp; 1<\/text>/);
  });

  test("keeps a line made of tspans, each of which can be a role layer", () => {
    const tile = readTileSvg(svg(`${BLADE}<text text-anchor="end" font-size="12" fill="#6b7280">`
      + `<tspan x="36" y="20" id="label">Room</tspan>`
      + `<tspan id="val" dx="8" font-size="13" fill="#2b2f37">21.9 °C</tspan><tspan> (</tspan>`
      + `<tspan id="val-sp">22 °C</tspan><tspan> SP)</tspan></text>`), SPEC);
    assert.equal(tile.svg.slice(tile.svg.indexOf("<text")),
      `<text text-anchor="end" font-size="12" x="36" y="20" class="fill-label">`
      + `<tspan class="fill-label" data-role="label">Room</tspan>`
      + `<tspan dx="8" font-size="13" class="fill-line" data-role="val">21.9 °C</tspan>`
      + `<tspan class="fill-label"> (</tspan>`
      + `<tspan class="fill-label" data-role="val" data-slot="sp">22 °C</tspan>`
      + `<tspan class="fill-label"> SP)</tspan></text>`);
    assert.deepEqual(tile.roles, ["label", "turn", "val"]);
  });

  test("rejects a line of tspans that breaks onto a second line", () => {
    const found = problems(svg(`${BLADE}<text font-size="12" fill="#6b7280">`
      + `<tspan x="4" y="10">One</tspan><tspan x="4" y="24">Two</tspan></text>`));
    assert.equal(found.length, 1);
    assert.match(found[0], /more than one line/);
  });

  test("rejects a tile that is the wrong size", () => {
    assert.deepEqual(problems(svg(BLADE, "0 0 24 24")), [`viewBox must be "0 0 40 40", 1 x 1 cells: "0 0 24 24"`]);
  });

  test("rejects a tile missing a required role", () => {
    const found = problems(svg(`<rect width="40" height="40" fill="#fff"/>`));
    assert.equal(found.length, 1);
    assert.match(found[0], /no layer named "turn"/);
  });

  test("rejects colours that aren't swatches, and shapes with no fill", () => {
    const found = problems(svg(`${BLADE}<rect width="40" height="40" fill="#123456"/><circle cx="2" cy="2" r="2"/>`));
    assert.equal(found.length, 2);
    assert.match(found[0], /fill "#123456" is not a swatch/);
    assert.match(found[1], /a <circle> has no fill/);
  });

  test("rejects scripts, handlers, links, images, and styles", () => {
    const text = svg(`${BLADE}<script>alert(1)</script><image href="x.png"/>
      <rect width="4" height="4" fill="#fff" onclick="alert(1)"/><a href="https://x"><rect width="4" height="4" fill="#fff"/></a>
      <rect width="4" height="4" fill="url(#g)"/><style>rect { fill: red }</style><foreignObject/>`);
    const found = problems(text);
    for (const what of ["<script>", "<image>", "onclick", "<a>", "url(#g)", "<style>", "<foreignObject>"]) {
      assert.ok(found.some((p) => p.includes(what)), `no problem names ${what}: ${found.join("; ")}`);
    }
  });

  test("rejects text and stroke sizes the style guide doesn't allow", () => {
    const found = problems(svg(`${BLADE}<text font-size="14" fill="#2b2f37">x</text>
      <line x1="0" y1="0" x2="4" y2="4" stroke="#2b2f37" stroke-width="3"/>`));
    assert.equal(found.length, 2);
    assert.match(found[0], /text must be 12 or 13 units/);
    assert.match(found[1], /stroke-width must be 1, 1.5, 2/);
  });

  test("rejects a transform on a role layer, since the role sets its own", () => {
    const found = problems(svg(`<line id="turn" x1="20" y1="10" x2="20" y2="30" stroke="#2b2f37" transform="rotate(45)"/>`));
    assert.equal(found.length, 1);
    assert.match(found[0], /layer "turn" has a transform/);
  });

  test("rejects XML that isn't well formed", () => {
    assert.deepEqual(problems("<svg><rect></svg>"), ["not well formed: </svg> closes <rect>"]);
  });
});
