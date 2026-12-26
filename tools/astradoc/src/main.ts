// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// astradoc: write the API docs of Astra's packages, as JSON, for
// a renderer such as the website (see doc.ts)
//
//   node tools/astradoc/src/main.ts [--out dir] [--release]
//
// tsc writes each package's .d.ts files to a temp folder, by the
// package's own config; astradoc reads them, and each module's
// header comment from its source, and writes doc-json/, or
// --out. It replaces the folder, so only one it wrote before:
// one with an index.json, or empty.
//
// Each type and member has its source line, at the commit the
// docs are of, and at its tag if HEAD is at one: a release's
// docs link to the release. If the files documented have
// changes not committed, astradoc warns: their lines are not
// that commit's.
//
// A package's public modules are those its package.json
// "exports" names, other than under "./internal/": only they are
// documented. An export's path is its module's path in src/:
// "./log" is src/log.ts, so a module is named by either.
//
// --release makes these errors: a release's docs must be of a
// tag, matching each package's version, and nothing else.
//

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { headerDoc, makeDocs, type SourceModule } from "./astradoc.ts";
import type { DocIndex, DocPackageInfo } from "./doc.ts";

/** The repo. */
const ROOT = resolve(import.meta.dirname, "../../..");

/** The packages documented, each with the config checking it. */
const PACKAGES = [
  { id: "shared", config: "tsconfig.shared.json" },
  { id: "client", config: "tsconfig.client.json" },
  { id: "server", config: "tsconfig.server.json" },
];

const { values } = parseArgs({
  options: { out: { type: "string" }, release: { type: "boolean" } },
});
const out = resolve(values.out ?? join(ROOT, "doc-json"));

// each package's info and version
const infos: DocPackageInfo[] = [];
const versions = new Map<string, string>();
const exports = new Map<string, Record<string, string>>();
for (const p of PACKAGES) {
  const pkgJson = JSON.parse(await readFile(join(ROOT, "core", p.id, "package.json"), "utf8"));
  infos.push({ id: p.id, name: pkgJson.name, desc: pkgJson.description ?? "" });
  versions.set(pkgJson.name, pkgJson.version);
  exports.set(p.id, pkgJson.exports);
}

// the commit and tag, and whether the files differ from them:
// checked first, so --release fails before the slow part
const commit = git("rev-parse", "HEAD");
const tag = exactTag();
const changed = git("status", "--porcelain", "--", ...PACKAGES.map((p) => `core/${p.id}/src`));
const dirty = changed !== "";
const problems: string[] = [];
if (tag === null && values.release) problems.push("HEAD is not at a tag");
for (const [name, version] of versions) {
  if (tag !== null && tag !== `v${version}`) problems.push(`tag ${tag} is not ${name}'s version, ${version}`);
}
if (dirty) {
  problems.push("these have changes not committed, so their lines are not those at HEAD:\n"
    + changed.split("\n").map((l) => `  ${l}`).join("\n"));
}
if (values.release && problems.length > 0) {
  console.error(`astradoc: not a release:\n${problems.map((p) => `- ${p}`).join("\n")}`);
  process.exit(1);
}
for (const p of problems) console.warn(`astradoc: warning: ${p}`);

const tmp = await mkdtemp(join(tmpdir(), "astradoc-"));
try {
  const modules: SourceModule[] = [];
  for (const p of PACKAGES) {
    const emitted = join(tmp, p.id);
    emitDts(p.config, emitted);
    const all = await readModules(p.id, join(emitted, "core", p.id, "src"));
    modules.push(...all.filter((m) => isPublic(exports.get(p.id)!, m.path)));
  }
  const docs = makeDocs(infos, modules);

  // write
  await clearOut(out);
  const index: DocIndex = { commit, tag, dirty, packages: infos };
  await writeJson(join(out, "index.json"), index);
  for (const pkg of docs.packages) await writeJson(join(out, pkg.id, "index.json"), pkg);
  for (const [ref, type] of docs.types) await writeJson(join(out, `${ref}.json`), type);
  console.log(`astradoc: ${docs.types.size} types in ${docs.packages.length} packages, to ${out}`);
} finally {
  await rm(tmp, { recursive: true, force: true });
}

/** Return the output of git `args`, trimmed. */
function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
}

/** Return the tag HEAD is at, or null if it is at none. */
function exactTag(): string | null {
  try {
    return execFileSync("git", ["describe", "--exact-match", "--tags", "HEAD"], {
      cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

/**
 * Write the .d.ts files of `config`'s code to `dir`. Throw if
 * tsc fails.
 */
function emitDts(config: string, dir: string): void {
  const tsc = join(ROOT, "node_modules/typescript/bin/tsc");
  const args = [
    "-p", config, "--noEmit", "false", "--rootDir", ".", "--outDir", dir,
    "--declaration", "--declarationMap", "--emitDeclarationOnly",
  ];
  execFileSync(process.execPath, [tsc, ...args], { cwd: ROOT, stdio: "inherit" });
}

/** Return package `pkg`'s modules, from its .d.ts in `dir`. */
async function readModules(pkg: string, dir: string): Promise<SourceModule[]> {
  const files = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith(".d.ts")).sort();
  return Promise.all(files.map(async (f) => {
    const path = f.slice(0, -".d.ts".length).split("\\").join("/");
    const file = `core/${pkg}/src/${path}.ts`;
    const src = await readFile(join(ROOT, file), "utf8");
    const dts = await readFile(join(dir, f), "utf8");
    const dtsMap = await readFile(join(dir, `${f}.map`), "utf8");
    return { pkg, path, file, dts, dtsMap, header: headerDoc(src) };
  }));
}

/**
 * Return whether module `path` ("store/store") is public by
 * package `exports`: exported at its own path, other than under
 * "./internal/", and not in a package's own `src/internal/`.
 * Throw if one is exported at another path, which the links, by
 * import path, would miss.
 */
function isPublic(exports: Record<string, string>, path: string): boolean {
  if (path.startsWith("internal/")) {
    return false;
  }
  const file = `./src/${path}.ts`;
  for (const [key, target] of Object.entries(exports)) {
    const [pre, post] = target.split("*");
    const sub = post === undefined
      ? (target === file ? "" : undefined)
      : file.startsWith(pre) && file.endsWith(post) ? file.slice(pre.length, file.length - post.length) : undefined;
    if (sub === undefined || key.startsWith("./internal/")) continue;
    if (key.replace("*", sub) !== `./${path}`) {
      throw new Error(`astradoc: export ${key} is ${file}, at another path`);
    }
    return true;
  }
  return false;
}

/**
 * Empty `dir`, if astradoc wrote it, or it is empty. Throw
 * otherwise.
 */
async function clearOut(dir: string): Promise<void> {
  if (!existsSync(dir)) return;
  if (!existsSync(join(dir, "index.json")) && (await readdir(dir)).length > 0) {
    throw new Error(`astradoc: ${dir} is not empty, and not astradoc's: not replacing it`);
  }
  await rm(dir, { recursive: true });
}

/** Write `value` to `file`, as JSON. */
async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value, null, 2) + "\n");
}
