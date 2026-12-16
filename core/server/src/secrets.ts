// Copyright (c) The Astra-OBI Authors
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
}

/**
 * @nodoc
 * Load secrets from env vars and .env file (if exists).
 */
export async function loadSecrets(
  dir: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Secrets> {
  const file = join(dir, ".env");
  const dotEnv = await readDotEnv(file);
  // an empty var counts as unset, in either place
  const set = (value: string | undefined) => (value === "" ? undefined : value);
  const get = (name: string) => set(env[name]) ?? set(dotEnv[name]);
  return {
    get,
    require(name) {
      const value = get(name);
      if (value === undefined) {
        throw new Error(`no ${name}: set it as an env var, or put it in ${file}`);
      }
      return value;
    },
  };
}

/** Read .env dotfile or return empty {} if not found. */
async function readDotEnv(file: string): Promise<NodeJS.ProcessEnv> {
  try {
    return parseEnv(await readFile(file, "utf8"));
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") {
      return {};
    }
    throw new Error(`cannot read ${file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
