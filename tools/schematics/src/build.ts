// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Where the tile files live, and how they are read and built.
// main.ts uses this to write the build, and the tests use it to
// check the build is up to date.
//

import { readdir, readFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { TILE_SPECS, type TileSet } from "@astra-obi/shared/internal/tile";
import { readTileSvg, TileError } from "./tiles.ts";

/** The repo. */
const ROOT = resolve(import.meta.dirname, "../../..");

/** Paths of the tile files. */
export const PATHS = {
  /** The repo. */
  root: ROOT,

  /** Folder of Astra's tiles, one SVG file each. */
  tilesDir: join(ROOT, "core/schematics/tiles"),

  /** Astra's tiles, built from the SVG files. */
  tilesJson: join(ROOT, "core/schematics/tiles.json"),

  /** Stylesheets the preview draws with, as the app does. */
  css: [join(ROOT, "core/client/css/tokens.css"), join(ROOT, "core/client/css/schematic.css")],

  /** Preview page, rebuilt each time and not kept in git. */
  preview: join(ROOT, "var/schematics-preview.html"),
};

//////////////////////////////////////////////////////////////////////////
// Read
//////////////////////////////////////////////////////////////////////////

/**
 * Return the tiles in folder `dir`, each checked against the
 * spec with the same name. With `all`, every spec must have a
 * tile, as Astra's own set must be complete; an ext's set may
 * replace just a few. Throw listing every problem, with the
 * file it was found in.
 */
export async function readTiles(dir: string, all: boolean): Promise<TileSet> {
  const tiles: TileSet = {};
  const problems: string[] = [];
  const files = (await readdir(dir)).filter((f) => f.endsWith(".svg")).sort();
  for (const file of files) {
    const name = basename(file, ".svg");
    const spec = TILE_SPECS.find((s) => s.name === name);
    if (spec === undefined) {
      problems.push(`${file}: no tile of Astra's is named "${name}", so nothing would draw it`);
      continue;
    }
    try {
      tiles[name] = readTileSvg(await readFile(join(dir, file), "utf8"), spec);
    } catch (err) {
      if (!(err instanceof TileError)) {
        throw err;
      }
      problems.push(...err.problems.map((p) => `${file}: ${p}`));
    }
  }
  if (all) {
    for (const spec of TILE_SPECS) {
      if (!files.includes(`${spec.name}.svg`)) {
        problems.push(`${spec.name}.svg: missing: ${spec.desc}`);
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(`${problems.length} problem(s) in the tiles of ${dir}\n  ${problems.join("\n  ")}`);
  }
  return tiles;
}

//////////////////////////////////////////////////////////////////////////
// Build
//////////////////////////////////////////////////////////////////////////

/**
 * Return the contents of `PATHS.tilesJson` for `tiles`, listed
 * in the same order as the specs.
 */
export function tilesJsonText(tiles: TileSet): string {
  const ordered = Object.fromEntries(TILE_SPECS.flatMap((s) => tiles[s.name] ? [[s.name, tiles[s.name]]] : []));
  return `${JSON.stringify(ordered, null, 2)}\n`;
}
