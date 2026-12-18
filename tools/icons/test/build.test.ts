// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { describe, test } from "node:test";
import { astraJsonText, overrides, PATHS, readAstra, readTabler } from "../src/build.ts";
import type { IconSet } from "../src/icons.ts";

describe("the icon set", () => {
  test("what is built from Astra's icons is up to date", async () => {
    const astra = await readAstra();
    const built = await readFile(PATHS.astraJson, "utf8");
    assert.ok(built === astraJsonText(astra), "icons out of date: run npm run icons");
  });

  test("every icon core and the apps name is one", async () => {
    const astra = JSON.parse(await readFile(PATHS.astraJson, "utf8")) as IconSet;
    const known = new Set([...Object.keys(await readTabler()), ...Object.keys(astra)]);
    const missing: string[] = [];
    for (const file of await sourceFiles()) {
      const lines = (await readFile(file, "utf8")).split("\n");
      for (const [i, line] of lines.entries()) {
        for (const m of line.matchAll(/\bicon\(\s*(["'])([^"']*)\1\s*\)/g)) {
          if (!known.has(m[2])) {
            missing.push(`${relative(PATHS.root, file)}:${i + 1}: no icon "${m[2]}"`);
          }
        }
      }
    }
    assert.deepEqual(missing, []);
  });
});

describe("overrides", () => {
  test("an Astra icon named as one of Tabler's overrides it", () => {
    const tabler: IconSet = { bolt: [], propeller: [] };
    const astra: IconSet = { "vav-box": [], propeller: [] };
    assert.deepEqual(overrides(astra, tabler), ["propeller"]);
  });
});

/** Return the TypeScript files of core's and the apps' sources. */
async function sourceFiles(): Promise<string[]> {
  const files: string[] = [];
  for (const top of ["core", "apps"]) {
    for (const pkg of await readdir(join(PATHS.root, top))) {
      const src = join(PATHS.root, top, pkg, "src");
      const found = await readdir(src, { recursive: true }).catch(() => []);
      files.push(...found.filter((f) => f.endsWith(".ts")).map((f) => join(src, f)));
    }
  }
  return files;
}
