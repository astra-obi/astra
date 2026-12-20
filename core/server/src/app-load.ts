// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// App loading API
//

import { access, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { AppDef } from "./app-def.ts";
import { AppServer } from "./app-server.ts";
import type { Log } from "./log.ts";

/**
 * The fields app.json may have; astra is not used yet. Unprefixed fields are
 * the app's metadata, except `app` and `server`, the module of each side;
 * app_ fields belong to its client side, server_ fields to its server side.
 */
const KNOWN = ["id", "name", "icon", "version", "astra", "app", "app_css", "server"];

/**
 * Load app `id` from {appDir}/app-{id}/app.json, and construct its server
 * side: the class its "server" module default-exports, or a plain
 * AppServer if it names none. Throw, naming the file, if there is no such app
 * or it is not valid.
 */
export async function loadApp(appDir: string, id: string, log: Log): Promise<AppDef> {
  // check id first: it becomes part of a path
  if (!isId(id)) {
    throw new Error(`bad app id ${JSON.stringify(id)}: use lowercase letters, digits, and dashes`);
  }
  const dir = join(appDir, `app-${id}`);
  const file = join(dir, "app.json");
  const bad = (why: string) => new Error(`bad app ${file}: ${why}`);

  // read app.json
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") {
      throw new Error(`no app "${id}": no ${file}`);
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
  const { name, icon, version, app: appJs, app_css: appCss = [], server: serverJs } = fields;
  if (typeof name !== "string" || name === "") {
    throw bad("name must be a non-empty string");
  }
  if (icon !== undefined && (typeof icon !== "string" || !isInside(icon) || !icon.endsWith(".svg"))) {
    throw bad(`icon must be the path of an .svg file inside the app's folder: ${JSON.stringify(icon)}`);
  }
  if (typeof version !== "string" || version === "") {
    throw bad(`version must be a non-empty string, such as "1.0.0"`);
  }
  if (typeof appJs !== "string" || !isInside(appJs)) {
    throw bad(`app must be a path inside the app's folder: ${JSON.stringify(appJs)}`);
  }
  if (!Array.isArray(appCss) || !appCss.every((f) => typeof f === "string" && isInside(f))) {
    throw bad(`app_css must be a list of paths inside the app's folder: ${JSON.stringify(appCss)}`);
  }
  if (serverJs !== undefined && (typeof serverJs !== "string" || !isInside(serverJs))) {
    throw bad(`server must be a path inside the app's folder: ${JSON.stringify(serverJs)}`);
  }

  // the client module's folder is served to browsers, so it is a folder of
  // its own (never the app's folder itself), holds the app's stylesheets,
  // and holds no server code
  const clientDir = dirname(normalize(appJs));
  if (clientDir === ".") {
    throw bad(`app must be in a folder of its own, such as "src/client/": ${JSON.stringify(appJs)}`);
  }
  for (const css of appCss) {
    if (!isInside(relative(clientDir, normalize(css)))) {
      throw bad(`app_css must be in the client's folder, ${clientDir}/: ${JSON.stringify(css)}`);
    }
  }
  if (icon !== undefined && !isInside(relative(clientDir, normalize(icon)))) {
    throw bad(`icon must be in the client's folder, ${clientDir}/: ${JSON.stringify(icon)}`);
  }
  if (serverJs !== undefined && isInside(relative(clientDir, normalize(serverJs)))) {
    throw bad(`server must not be in the client's folder, which is served to browsers: ${JSON.stringify(serverJs)}`);
  }

  // the client's files must be there: browsers ask for them later, where a
  // missing one would fail quietly
  for (const f of [appJs, ...appCss, ...(icon === undefined ? [] : [icon])]) {
    try {
      await access(join(dir, f));
    } catch {
      throw bad(`no such file: ${f}`);
    }
  }

  // load its AppServer class
  let ServerClass: typeof AppServer = AppServer;
  if (serverJs !== undefined) {
    const mod = await import(pathToFileURL(join(dir, serverJs)).href);
    const cls: unknown = mod.default;
    if (typeof cls !== "function" || !(cls === AppServer || cls.prototype instanceof AppServer)) {
      throw bad(`${serverJs} must default-export a class that extends AppServer`);
    }
    ServerClass = cls as typeof AppServer;
  }

  // construct it
  return new AppDef(id, name, icon, version, dir, appJs, appCss, (app) => new ServerClass(app, log));
}

/** Whether `s` is a valid app id: lowercase letters, digits, and dashes. */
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
