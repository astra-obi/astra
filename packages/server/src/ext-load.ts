// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Ext loading API
//

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Ext } from "./ext.ts";

/** The fields ext.json may have; only id and name are used so far. */
const KNOWN = ["id", "name", "version", "astra", "client", "server"];

/**
 * Load ext `id` from {extDir}/ext-{id}/ext.json. Throws, naming the file, if
 * there is no such ext or its ext.json is not valid.
 */
export async function loadExt(extDir: string, id: string): Promise<Ext> {
  // check id first: it becomes part of a path
  if (!isId(id)) {
    throw new Error(`bad ext id ${JSON.stringify(id)}: use lowercase letters, digits, and dashes`);
  }
  const file = join(extDir, `ext-${id}`, "ext.json");
  const bad = (why: string) => new Error(`bad ext ${file}: ${why}`);

  // read ext.json
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") {
      throw new Error(`no ext "${id}": no ${file}`);
    }
    throw bad(message(err));
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw bad(message(err));
  }

  // check it
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw bad("not a JSON object");
  }
  const fields = json as Record<string, unknown>;
  for (const key of Object.keys(fields)) {
    if (!KNOWN.includes(key)) {
      throw bad(`unknown field "${key}" (known: ${KNOWN.join(", ")})`);
    }
  }
  if (fields.id !== id) {
    throw bad(`id must be "${id}", to match its folder: ${JSON.stringify(fields.id)}`);
  }
  const { name } = fields;
  if (typeof name !== "string" || name === "") {
    throw bad("name must be a non-empty string");
  }
  return new Ext(id, name);
}

/** Whether `s` is a valid ext id: lowercase letters, digits, and dashes. */
function isId(s: string): boolean {
  return /^[a-z][a-z0-9-]*$/.test(s);
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
