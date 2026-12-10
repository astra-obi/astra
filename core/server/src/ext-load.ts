// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Ext loading API
//

import { readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { Ext } from "./ext.ts";
import { ExtServer } from "./ext-server.ts";
import type { ServerContext } from "./server-context.ts";

/** The fields ext.json may have; astra is not used yet. */
const KNOWN = ["id", "name", "version", "astra", "client", "server"];

/**
 * Load ext `id` from {extDir}/ext-{id}/ext.json, and construct its server
 * side: the class its "server" module default-exports, or a plain ExtServer
 * if it names none. Throws, naming the file, if there is no such ext or it is
 * not valid.
 */
export async function loadExt(extDir: string, id: string, cx: ServerContext): Promise<Ext> {
  // check id first: it becomes part of a path
  if (!isId(id)) {
    throw new Error(`bad ext id ${JSON.stringify(id)}: use lowercase letters, digits, and dashes`);
  }
  const dir = join(extDir, `ext-${id}`);
  const file = join(dir, "ext.json");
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
  const { name, version, client, server } = fields;
  if (typeof name !== "string" || name === "") {
    throw bad("name must be a non-empty string");
  }
  if (typeof version !== "string" || version === "") {
    throw bad(`version must be a non-empty string, such as "1.0.0"`);
  }
  if (client !== undefined && (typeof client !== "string" || !isInside(client))) {
    throw bad(`client must be a path inside the ext's folder: ${JSON.stringify(client)}`);
  }
  if (server !== undefined && (typeof server !== "string" || !isInside(server))) {
    throw bad(`server must be a path inside the ext's folder: ${JSON.stringify(server)}`);
  }

  // the client module's folder is served to browsers, so it is a folder of
  // its own (never the ext's folder itself), and holds no server code
  if (client !== undefined) {
    const clientDir = dirname(normalize(client));
    if (clientDir === ".") {
      throw bad(`client must be in a folder of its own, such as "src/client/": ${JSON.stringify(client)}`);
    }
    if (server !== undefined && isInside(relative(clientDir, normalize(server)))) {
      throw bad(`server must not be in the client's folder, which is served to browsers: ${JSON.stringify(server)}`);
    }
  }

  // load its ExtServer class
  let ServerClass: typeof ExtServer = ExtServer;
  if (server !== undefined) {
    const mod = await import(pathToFileURL(join(dir, server)).href);
    const cls: unknown = mod.default;
    if (typeof cls !== "function" || !(cls === ExtServer || cls.prototype instanceof ExtServer)) {
      throw bad(`${server} must default-export a class that extends ExtServer`);
    }
    ServerClass = cls as typeof ExtServer;
  }

  // construct it
  return new Ext(id, name, version, dir, client, (ext) => new ServerClass(ext, cx));
}

/** Whether `s` is a valid ext id: lowercase letters, digits, and dashes. */
function isId(s: string): boolean {
  return /^[a-z][a-z0-9-]*$/.test(s);
}

/** Whether `path` is relative and stays inside its folder. */
function isInside(path: string): boolean {
  const p = normalize(path);
  return !isAbsolute(p) && p !== ".." && !p.startsWith("../");
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
