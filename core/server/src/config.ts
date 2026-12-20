// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra runtime configuration file:
//
//   {
//     "host": "127.0.0.1",
//     "port": 8080,
//     "apps": ["comfort", "equip", "findings"]
//   }
//
// Public settings only: secrets come from env vars or .env (server/secrets).
//

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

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
}

/**
 * What each setting is when astra.json leaves it out.
 */
export const DEFAULTS: Config = {
  host: "127.0.0.1",
  port: 8080,
  apps: [],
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
  const { host, port, apps } = { ...DEFAULTS, ...(json as Record<string, unknown>) };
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
  return { host, port, apps };
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
