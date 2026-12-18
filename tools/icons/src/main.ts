// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// icons: build Astra's icon set (core/client/icons/README.md)
//
//   npm run icons             check and build Astra's own icons
//   npm run icons -- update   copy Tabler's icons in from the
//                             @tabler/icons devDependency, then
//                             build
//
// Build reads core/client/icons/astra/*.svg, checks and cleans
// each (icons.ts), and writes:
//
//   core/client/icons/astra/astra-nodes.json
//       the icons, in Tabler's form
//   var/icons-preview.html
//       Astra's icons beside some of Tabler's
//
// It fails, writing nothing, if an icon cannot be used.
//
// An Astra icon named as one of Tabler's overrides it: the
// build lists each, and the preview shows both. An update lists
// those that override only now, Tabler having added the name:
// a clash, unless meant.
//

import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { astraJsonText, overrides, PATHS, readAstra, readTabler } from "./build.ts";
import { previewHtml } from "./icons.ts";

//////////////////////////////////////////////////////////////////////////
// Main
//////////////////////////////////////////////////////////////////////////

const command = process.argv[2] ?? "build";
try {
  if (command === "update") {
    await update();
  } else if (command === "build") {
    await build();
  } else {
    throw new Error(`unknown command "${command}": use build or update`);
  }
} catch (err) {
  console.error(`icons: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}

/**
 * Copy Tabler's icons and license from @tabler/icons, then
 * build; list the Astra icons that override one of Tabler's
 * only now.
 */
async function update(): Promise<void> {
  const before = new Set(Object.keys(await readTabler().catch(() => ({}))));
  const require = createRequire(join(PATHS.root, "package.json"));
  const pkgJson = require.resolve("@tabler/icons/package.json");
  const pkg = JSON.parse(await readFile(pkgJson, "utf8")) as { version: string };
  await mkdir(PATHS.tablerDir, { recursive: true });
  await copyFile(join(dirname(pkgJson), "tabler-nodes-outline.json"), PATHS.tablerJson);
  await copyFile(join(dirname(pkgJson), "LICENSE"), join(PATHS.tablerDir, "LICENSE"));
  await writeFile(join(PATHS.tablerDir, "VERSION"), `${pkg.version}\n`);
  console.log(`icons: copied Tabler ${pkg.version}`);

  const fresh = (await build()).filter((n) => !before.has(n));
  if (fresh.length > 0) {
    console.log(`icons: Tabler ${pkg.version} adds ${fresh.length} name(s) Astra has, so Astra's now override them:`);
    console.log(`  ${fresh.join("\n  ")}`);
    console.log("  Keep each, rename it, or delete it to use Tabler's.");
  }
}

/**
 * Check and build Astra's icons, and the preview; list, and
 * return, the names of Astra's that override Tabler's.
 */
async function build(): Promise<string[]> {
  const [tabler, astra] = await Promise.all([readTabler(), readAstra()]);
  await writeFile(PATHS.astraJson, astraJsonText(astra));
  await mkdir(dirname(PATHS.preview), { recursive: true });
  await writeFile(PATHS.preview, previewHtml(astra, tabler));

  const version = (await readFile(join(PATHS.tablerDir, "VERSION"), "utf8")).trim();
  const over = overrides(astra, tabler);
  console.log(`icons: ${Object.keys(tabler).length} Tabler (${version}), ${Object.keys(astra).length} Astra`);
  for (const name of over) {
    console.log(`  astra/${name}.svg overrides Tabler's`);
  }
  console.log(`  preview: ${PATHS.preview}`);
  return over;
}
