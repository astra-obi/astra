// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// The icon set's files, and what the build makes of them: for
// main.ts to write, and tests to check
//

import { readdir, readFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { IconError, type IconSet, isIconName, readIconSvg } from "./icons.ts";

/** The repo. */
const ROOT = resolve(import.meta.dirname, "../../..");

/** Where the icon set's files are. */
export const PATHS = {
  /** The repo. */
  root: ROOT,

  /** Tabler's icons, as Tabler ships them, its license, and version. */
  tablerDir: join(ROOT, "core/client/icons/tabler"),

  /** Tabler's outline icons. */
  tablerJson: join(ROOT, "core/client/icons/tabler/tabler-nodes-outline.json"),

  /** Astra's own icons: an SVG file each, and what is built of them. */
  astraDir: join(ROOT, "core/client/icons/astra"),

  /** Astra's icons, built from the SVG files. */
  astraJson: join(ROOT, "core/client/icons/astra/astra-nodes.json"),

  /** The preview page, built; not in git. */
  preview: join(ROOT, "var/icons-preview.html"),
};

//////////////////////////////////////////////////////////////////////////
// Read
//////////////////////////////////////////////////////////////////////////

/** Return Tabler's icons, from `PATHS.tablerJson`. */
export async function readTabler(): Promise<IconSet> {
  return JSON.parse(await readFile(PATHS.tablerJson, "utf8")) as IconSet;
}

/**
 * Return Astra's icons, from the SVG files in `PATHS.astraDir`.
 * Throw listing every problem, with each file's name, if any
 * cannot be used.
 */
export async function readAstra(): Promise<IconSet> {
  const astra: IconSet = {};
  const problems: string[] = [];
  const files = (await readdir(PATHS.astraDir)).filter((f) => f.endsWith(".svg")).sort();
  for (const file of files) {
    const name = basename(file, ".svg");
    const at = `astra/${file}`;
    if (!isIconName(name)) {
      problems.push(`${at}: name it in lowercase words joined by dashes, such as "vav-box.svg"`);
      continue;
    }
    try {
      astra[name] = readIconSvg(await readFile(join(PATHS.astraDir, file), "utf8"));
    } catch (err) {
      if (!(err instanceof IconError)) {
        throw err;
      }
      problems.push(...err.problems.map((p) => `${at}: ${p}`));
    }
  }
  if (problems.length > 0) {
    throw new Error(`${problems.length} problem(s) in Astra's icons\n  ${problems.join("\n  ")}`);
  }
  return astra;
}

//////////////////////////////////////////////////////////////////////////
// Build
//////////////////////////////////////////////////////////////////////////

/**
 * Return the names of Astra's icons in `astra` that override
 * Tabler's of the same name in `tabler`, sorted.
 */
export function overrides(astra: IconSet, tabler: IconSet): string[] {
  return Object.keys(astra).filter((n) => Object.hasOwn(tabler, n)).sort();
}

/** Return the text of `PATHS.astraJson` for Astra's icons `astra`. */
export function astraJsonText(astra: IconSet): string {
  return `${JSON.stringify(astra, null, 2)}\n`;
}
