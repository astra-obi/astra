// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// schematics: build the tiles that schematics are drawn with
// (see core/schematics/README.md)
//
//   npm run schematics                 check and build Astra's
//                                      tiles
//   npm run schematics -- preview DIR  check an ext's tiles in
//                                      folder DIR, and preview
//                                      them next to Astra's
//
// A build reads core/schematics/tiles/*.svg, checks and cleans
// each one (tiles.ts), and writes:
//
//   core/schematics/tiles.json
//       the cleaned tiles, ready to draw
//   var/schematics-preview.html
//       a page showing every tile, and a sample VAV drawn
//       from them in a few states
//
// If any tile has a problem, it writes nothing and lists them.
//

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { TileSet } from "@astra-obi/shared/internal/tile";
import { PATHS, readTiles, tilesJsonText } from "./build.ts";
import { previewHtml } from "./preview.ts";

//////////////////////////////////////////////////////////////////////////
// Main
//////////////////////////////////////////////////////////////////////////

const command = process.argv[2] ?? "build";
try {
  if (command === "build") {
    await build();
  } else if (command === "preview" && process.argv[3] !== undefined) {
    await preview(resolve(process.argv[3]));
  } else {
    throw new Error(`unknown command "${process.argv.slice(2).join(" ")}": use build, or preview DIR`);
  }
} catch (err) {
  console.error(`schematics: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}

/** Check and build Astra's tiles, and write the preview. */
async function build(): Promise<void> {
  const tiles = await readTiles(PATHS.tilesDir, true);
  await writeFile(PATHS.tilesJson, tilesJsonText(tiles));
  await writePreview(previewHtml(tiles));
  console.log(`schematics: ${Object.keys(tiles).length} tiles`);
  console.log(`  preview: ${PATHS.preview}`);
}

/**
 * Check the tiles in folder `dir`, and write a preview showing
 * them next to Astra's built tiles.
 */
async function preview(dir: string): Promise<void> {
  const ext = await readTiles(dir, false);
  const astra = JSON.parse(await readFile(PATHS.tilesJson, "utf8")) as TileSet;
  await writePreview(previewHtml(astra, { dir, tiles: ext }));
  console.log(`schematics: ${Object.keys(ext).length} tiles in ${dir}, all fit`);
  console.log(`  preview: ${PATHS.preview}`);
}

/** Write `html` as the preview page. */
async function writePreview(html: string): Promise<void> {
  await mkdir(dirname(PATHS.preview), { recursive: true });
  await writeFile(PATHS.preview, html);
}
