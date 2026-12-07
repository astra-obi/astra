// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Static handler: serves the files in a directory
//

import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { extname, resolve, sep } from "node:path";
import type { HttpRouteHandler } from "./http-route.ts";

/**
 * A handler serving the files under `dir`, for a route whose path ends in
 * `*`: with path "/static/*", GET /static/a/b.css answers `dir`/a/b.css.
 * Anything outside `dir`, a dotfile, or a file that is not there is a 404.
 * A .ts file is served as JS, its types stripped (until a build step makes
 * the JS).
 */
export function staticRouteHandler(dir: string): HttpRouteHandler {
  const root = resolve(dir);
  return async (_req, args) => {
    const path = args["*"] ?? "";
    if (path.includes("\0") || path.split("/").some((s) => s.startsWith("."))) {
      return notFound();
    }
    const file = resolve(root, path);
    if (!file.startsWith(root + sep)) {
      return notFound();
    }

    let bytes: Buffer;
    try {
      bytes = await readFile(file);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "EISDIR" || code === "ENOTDIR") {
        return notFound();
      }
      throw err;
    }

    const ext = extname(file).toLowerCase();
    if (ext === ".ts") {
      return new Response(stripTypeScriptTypes(bytes.toString("utf8")), {
        headers: { "content-type": "text/javascript; charset=utf-8" },
      });
    }
    return new Response(new Uint8Array(bytes), {
      headers: { "content-type": contentTypes[ext] ?? "application/octet-stream" },
    });
  };
}

/** Content types by file extension. */
const contentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function notFound(): Response {
  return new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
