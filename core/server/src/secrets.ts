// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra Secrets API
//

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";

export interface Secrets {
  /** Get secret for 'name' or 'undefined' if not found. */
  get(name: string): string | undefined;

  /** Get secret for 'name' or throw if not found. */
  require(name: string): string;

  /**
   * Return the name of every secret set: those in .env first,
   * in the file's order, then those only in env vars.
   */
  names(): string[];
}

/**
 * Load secrets from env vars and .env file (if exists).
 */
export async function loadSecrets(
  dir: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Secrets> {
  const file = join(dir, ".env");
  const { vals: dotEnv, order } = await readDotEnv(file);
  // an empty var counts as unset, in either place; env vars win
  const set = (value: string | undefined) => (value === "" ? undefined : value);
  const get = (name: string) => set(env[name]) ?? set(dotEnv[name]);
  return {
    get,
    names() {
      const names = new Set([...order, ...Object.keys(dotEnv), ...Object.keys(env)]);
      return [...names].filter((name) => get(name) !== undefined);
    },
    require(name) {
      const value = get(name);
      if (value === undefined) {
        throw new Error(`no ${name}: set it as an env var, or put it in ${file}`);
      }
      return value;
    },
  };
}

/**
 * Read .env dotfile: its values, and their names in the file's
 * order, which `parseEnv` does not keep. Empty if not found.
 */
async function readDotEnv(file: string): Promise<{ vals: NodeJS.ProcessEnv; order: string[] }> {
  try {
    const text = await readFile(file, "utf8");
    const order = [...text.matchAll(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm)].map((m) => m[1]);
    return { vals: parseEnv(text), order };
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") {
      return { vals: {}, order: [] };
    }
    throw new Error(`cannot read ${file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
