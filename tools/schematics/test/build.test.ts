// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { SCHEMATIC_TONES } from "@astra-obi/shared/internal/schematic";
import { PATHS, readTiles, tilesJsonText } from "../src/build.ts";
import { previewHtml } from "../src/preview.ts";

describe("Astra's tiles", () => {
  test("the built tiles.json matches the SVG files", async () => {
    const tiles = await readTiles(PATHS.tilesDir, true);
    const built = await readFile(PATHS.tilesJson, "utf8");
    assert.ok(built === tilesJsonText(tiles), "tiles out of date: run npm run schematics");
  });

  test("the VAV has a separate space summary and two open duct ends", async () => {
    const tiles = await readTiles(PATHS.tilesDir, true);
    const html = previewHtml(tiles);
    const diagrams = samples(html, "mech.vav");
    assert.equal(diagrams.length, 6);
    for (const [, svg] of diagrams) {
      assert.equal(svg.match(/data-tile="duct-end"/g)?.length, 2);
      assert.match(svg, /data-tile="duct-end"[^>]*data-turn="180" data-reverse/);
      assert.match(svg, /data-tile="space"[^>]*translate\(\d+ 40\)/);
      assert.match(svg, /data-slot="sp"/);
      assert.ok(svg.indexOf('data-tile="fan"') < svg.indexOf('data-tile="coil"'));
    }
  });

  test("the AHU has a return duct over its supply, joined by its mixing box", async () => {
    const tiles = await readTiles(PATHS.tilesDir, true);
    const diagrams = samples(previewHtml(tiles), "mech.ahu");
    assert.equal(diagrams.length, 6);
    for (const [, svg] of diagrams) {
      assert.equal(svg.match(/data-tile="duct-end"/g)?.length, 4);
      assert.equal(svg.match(/data-tile="mixing-box"/g)?.length, 1);
      assert.match(svg, /data-tile="filter"/);
      assert.match(svg, /data-tile="probe"[^>]*data-turn="180"/);
      assert.match(svg, /data-role="turn" data-slot="damper" data-point="s\.1\.\d+"/);
    }
  });

  test("the plant has its boiler, then its pumps, with pipes that flow while they run", async () => {
    const tiles = await readTiles(PATHS.tilesDir, true);
    const diagrams = samples(previewHtml(tiles), "mech.boiler");
    assert.equal(diagrams.length, 6);
    for (const [, svg] of diagrams) {
      assert.equal(svg.match(/data-tile="boiler"/g)?.length, 1);
      assert.equal(svg.match(/data-tile="pump"/g)?.length, 2);
      assert.match(svg, /data-tile="boiler"[^>]*data-mark/);
      assert.match(svg, /data-tile="pipe"[^>]*data-tone="hot"[^>]*data-points="s\.2\.5 s\.3\.5"/);
      assert.match(svg, /data-tile="loads"/);
    }
  });

  test("the stylesheet has a token and a rule for every tone", async () => {
    const [tokens, css] = await Promise.all(PATHS.css.map((p) => readFile(p, "utf8")));
    for (const tone of SCHEMATIC_TONES) {
      assert.match(tokens, new RegExp(`--astra-schematic-${tone}:`), tone);
      assert.match(css, new RegExp(`\\[data-tone="${tone}"\\] \\{ --tone: var\\(--astra-schematic-${tone}\\); \\}`), tone);
    }
  });
});

/** Return the sample diagrams of asset type `type` in `html`. */
function samples(html: string, type: string): RegExpExecArray[] {
  const re = new RegExp(`<div class="sample" data-type="${type}"[^>]*><svg class="astra-schematic"[^>]*>([\\s\\S]*?)</svg>`, "g");
  return [...html.matchAll(re)];
}

describe("readTiles", () => {
  test("an ext can replace just some of the tiles", async () => {
    await withDir({ "fan.svg": await readFile(join(PATHS.tilesDir, "fan.svg"), "utf8") }, async (dir) => {
      assert.deepEqual(Object.keys(await readTiles(dir, false)), ["fan"]);
    });
  });

  test("Astra's own set must be complete, and unknown tile names are rejected", async () => {
    await withDir({ "fan.svg": await readFile(join(PATHS.tilesDir, "fan.svg"), "utf8"), "sprocket.svg": "<svg/>" },
      async (dir) => {
        await assert.rejects(readTiles(dir, true), (err: Error) => {
          assert.match(err.message, /sprocket.svg: no tile of Astra's is named "sprocket"/);
          assert.match(err.message, /damper.svg: missing/);
          assert.doesNotMatch(err.message, /fan.svg/);
          return true;
        });
      });
  });
});

/** Run `fn` in a temporary folder holding `files`. */
async function withDir(files: Record<string, string>, fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "astra-tiles-"));
  try {
    for (const [name, text] of Object.entries(files)) {
      await writeFile(join(dir, name), text);
    }
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
