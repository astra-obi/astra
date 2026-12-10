// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Ext loading API
//

import { access, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { Ext } from "./ext.ts";
import { ExtServer } from "./ext-server.ts";
import type { ServerContext } from "./server-context.ts";

/**
 * The fields ext.json may have; astra is not used yet. Unprefixed fields are
 * the ext's own; client_ fields are its client side, server_ its server side.
 */
const KNOWN = ["id", "name", "version", "astra", "client_js", "client_css", "server_js"];

/**
 * Load ext `id` from {extDir}/ext-{id}/ext.json, and construct its server
 * side: the class its "server_js" module default-exports, or a plain
 * ExtServer if it names none. Throw, naming the file, if there is no such ext
 * or it is not valid.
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
  const { name, version, client_js: clientJs, client_css: clientCss = [], server_js: serverJs } = fields;
  if (typeof name !== "string" || name === "") {
    throw bad("name must be a non-empty string");
  }
  if (typeof version !== "string" || version === "") {
    throw bad(`version must be a non-empty string, such as "1.0.0"`);
  }
  if (clientJs !== undefined && (typeof clientJs !== "string" || !isInside(clientJs))) {
    throw bad(`client_js must be a path inside the ext's folder: ${JSON.stringify(clientJs)}`);
  }
  if (!Array.isArray(clientCss) || !clientCss.every((f) => typeof f === "string" && isInside(f))) {
    throw bad(`client_css must be a list of paths inside the ext's folder: ${JSON.stringify(clientCss)}`);
  }
  if (serverJs !== undefined && (typeof serverJs !== "string" || !isInside(serverJs))) {
    throw bad(`server_js must be a path inside the ext's folder: ${JSON.stringify(serverJs)}`);
  }

  // the client module's folder is served to browsers, so it is a folder of
  // its own (never the ext's folder itself), holds the ext's stylesheets,
  // and holds no server code
  if (clientJs === undefined && clientCss.length > 0) {
    throw bad("client_css needs a client_js: stylesheets are served from the client's folder");
  }
  if (clientJs !== undefined) {
    const clientDir = dirname(normalize(clientJs));
    if (clientDir === ".") {
      throw bad(`client_js must be in a folder of its own, such as "src/client/": ${JSON.stringify(clientJs)}`);
    }
    for (const css of clientCss) {
      if (!isInside(relative(clientDir, normalize(css)))) {
        throw bad(`client_css must be in the client's folder, ${clientDir}/: ${JSON.stringify(css)}`);
      }
    }
    if (serverJs !== undefined && isInside(relative(clientDir, normalize(serverJs)))) {
      throw bad(`server_js must not be in the client's folder, which is served to browsers: ${JSON.stringify(serverJs)}`);
    }
  }

  // the client's files must be there: browsers ask for them later, where a
  // missing one would fail quietly
  for (const f of [...(clientJs === undefined ? [] : [clientJs]), ...clientCss]) {
    try {
      await access(join(dir, f));
    } catch {
      throw bad(`no such file: ${f}`);
    }
  }

  // load its ExtServer class
  let ServerClass: typeof ExtServer = ExtServer;
  if (serverJs !== undefined) {
    const mod = await import(pathToFileURL(join(dir, serverJs)).href);
    const cls: unknown = mod.default;
    if (typeof cls !== "function" || !(cls === ExtServer || cls.prototype instanceof ExtServer)) {
      throw bad(`${serverJs} must default-export a class that extends ExtServer`);
    }
    ServerClass = cls as typeof ExtServer;
  }

  // construct it
  return new Ext(id, name, version, dir, clientJs, clientCss, (ext) => new ServerClass(ext, cx));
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
