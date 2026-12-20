// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra runtime configuration file:
//
//   {
//     "host": "127.0.0.1",
//     "port": 8080,
//     "apps": ["comfort", "equip", "findings"],
//     "brand": { "name": "Kestrel", ... }
//   }
//
// Public settings only: secrets come from env vars or .env (server/secrets).
//

import { statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";

export interface Config {
  /**
   * Host or IP address to listen on: "127.0.0.1" for this
   * machine only, "0.0.0.0" for all networks.
   */
  host: string;

  /** Port number to listen on for HTTP requests. */
  port: number;

  /** The ids of the apps to load, in order. */
  apps: string[];

  /** The deployment's brand; Astra's own if undefined. */
  brand?: BrandConfig;
}

/**
 * A deployment's brand, as astra.json sets it: its name, and its
 * artwork, each file a path from astra.json's folder, resolved
 * here to a full path. What it leaves out is Astra's own (see
 * brand.ts).
 */
export interface BrandConfig {
  /** Name, in each page's title: "Kestrel". */
  name: string;

  /** Logo, at the top of the apps bar. */
  logo?: BrandArt;

  /** Square mark, at the top of the apps bar when collapsed. */
  mark?: BrandArt;

  /** Logo on the sign-in page, if not `logo`. */
  signin?: BrandArt;

  /** Browser tab icon, if not the light `mark`. */
  favicon?: string;
}

/**
 * An image for the light and the dark color schemes: the same
 * file for both, if astra.json names one.
 */
export interface BrandArt {
  /** Full path of the image for the light scheme. */
  light: string;

  /** Full path of the image for the dark scheme. */
  dark: string;
}

/**
 * What each setting is when astra.json leaves it out.
 */
export const DEFAULTS: Config = {
  host: "127.0.0.1",
  port: 8080,
  apps: [],
  brand: undefined,
};

/**
 * Read and check astra.json, by default the one where Astra runs. A missing
 * or malformed one is an error, saying where.
 */
export async function readConfig(path = resolve("astra.json")): Promise<Config> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") {
      throw new Error(`no config at ${path}: run Astra where its astra.json is`);
    }
    throw new Error(`cannot read config ${path}: ${message(err)}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw new Error(`config ${path} is not valid JSON: ${message(err)}`);
  }
  return checkConfig(json, path);
}

/**
 * Check a parsed astra.json and fill in defaults. Throws, saying
 * what is wrong and where.
 */
export function checkConfig(json: unknown, path: string): Config {
  const bad = (what: string) => new Error(`config ${path}: ${what}`);
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw bad("expected an object");
  }
  const known = Object.keys(DEFAULTS);
  for (const key of Object.keys(json)) {
    if (!known.includes(key)) {
      throw bad(`unknown setting "${key}" (known: ${known.join(", ")})`);
    }
  }
  const { host, port, apps, brand } = { ...DEFAULTS, ...(json as Record<string, unknown>) };
  if (typeof host !== "string") {
    throw bad('host must be a string, such as "127.0.0.1"');
  }
  if (typeof port !== "number" || !Number.isInteger(port) || port < 0 || port > 65535) {
    throw bad("port must be a whole number from 0 to 65535");
  }
  if (!Array.isArray(apps) || !apps.every((e) => typeof e === "string")) {
    throw bad('apps must be a list of app ids, such as ["equip"]');
  }
  const dup = apps.find((e, i) => apps.indexOf(e) !== i);
  if (dup !== undefined) {
    throw bad(`apps lists "${dup}" twice`);
  }
  if (brand === undefined) {
    return { host, port, apps };
  }
  return { host, port, apps, brand: checkBrand(brand, dirname(resolve(path)), bad) };
}

/**
 * Check astra.json's `brand`, with its paths from `dir`, and
 * resolve them; throw `bad`, saying what is wrong.
 */
function checkBrand(json: unknown, dir: string, bad: (what: string) => Error): BrandConfig {
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw bad("brand must be an object, such as { \"name\": \"Kestrel\" }");
  }
  const known = ["name", "logo", "mark", "signin", "favicon"];
  for (const key of Object.keys(json)) {
    if (!known.includes(key)) {
      throw bad(`unknown brand setting "${key}" (known: ${known.join(", ")})`);
    }
  }
  const { name, logo, mark, signin, favicon } = json as Record<string, unknown>;
  if (typeof name !== "string" || name.trim() === "") {
    throw bad("brand.name must be a name, such as \"Kestrel\"");
  }
  if ((logo === undefined) !== (mark === undefined)) {
    throw bad("brand.logo and brand.mark go together: set both, or neither");
  }
  const brand: BrandConfig = { name: name.trim() };
  if (logo !== undefined) brand.logo = checkArt(logo, "brand.logo", dir, bad);
  if (mark !== undefined) brand.mark = checkArt(mark, "brand.mark", dir, bad);
  if (signin !== undefined) brand.signin = checkArt(signin, "brand.signin", dir, bad);
  if (favicon !== undefined) brand.favicon = checkImage(favicon, "brand.favicon", dir, bad);
  return brand;
}

/**
 * Check brand image `what`: one path, for both color schemes,
 * or { "light", "dark" }; return the full paths.
 */
function checkArt(json: unknown, what: string, dir: string, bad: (what: string) => Error): BrandArt {
  if (typeof json === "string") {
    const file = checkImage(json, what, dir, bad);
    return { light: file, dark: file };
  }
  const keys = typeof json === "object" && json !== null && !Array.isArray(json) ? Object.keys(json) : [];
  if (keys.length !== 2 || !keys.includes("light") || !keys.includes("dark")) {
    throw bad(`${what} must be a path, or { "light": path, "dark": path }`);
  }
  const { light, dark } = json as Record<string, unknown>;
  return {
    light: checkImage(light, `${what}.light`, dir, bad),
    dark: checkImage(dark, `${what}.dark`, dir, bad),
  };
}

/**
 * Check brand image `what`: a path from `dir` to an image file
 * of a kind a browser shows; return its full path.
 */
function checkImage(json: unknown, what: string, dir: string, bad: (what: string) => Error): string {
  if (typeof json !== "string" || json === "") {
    throw bad(`${what} must be a path, such as "brand/logo.svg"`);
  }
  if (!IMAGE_TYPES.includes(extname(json).toLowerCase())) {
    throw bad(`${what} must be an image: ${IMAGE_TYPES.join(", ")}: ${JSON.stringify(json)}`);
  }
  const file = resolve(dir, json);
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) {
    throw bad(`${what}: no file at ${file}`);
  }
  return file;
}

/** The kinds of image a brand may use, by file extension. */
const IMAGE_TYPES = [".svg", ".png", ".webp", ".jpg", ".jpeg", ".ico"];

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
