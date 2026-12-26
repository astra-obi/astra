// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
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
    const diagrams = [...html.matchAll(/<svg class="tile vav"[^>]*>([\s\S]*?)<\/svg>/g)];
    assert.equal(diagrams.length, 4);
    for (const [, svg] of diagrams) {
      assert.equal(svg.match(/data-tile="duct-end"/g)?.length, 2);
      assert.match(svg, /class="outlet"/);
      assert.match(svg, /data-tile="space"[^>]*translate\(\d+ 0\)/);
      assert.match(svg, /data-slot="sp"/);
      assert.ok(svg.indexOf('data-tile="fan"') < svg.indexOf('data-tile="coil"'));
    }
  });
});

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
