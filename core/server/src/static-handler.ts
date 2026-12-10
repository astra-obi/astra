// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Static handler: serves the files in a directory
//
// TODO FIXIT: browsers check every file on every page load (no-cache and an
// ETag). Fine for now; slow on a far-away connection. See staticRouteHandler.
//

import { readFile, stat } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { extname, resolve, sep } from "node:path";
import type { HttpRouteHandler } from "./http-route.ts";

/**
 * A handler serving the files under `dir`, for a route whose path ends in
 * `*`: with path "/static/*", GET /static/a/b.css answers `dir`/a/b.css.
 * Anything outside `dir`, a dotfile, or a file that is not there is a 404.
 * A .ts file is served as JS, its types stripped (until a build step makes
 * the JS).
 *
 * TODO FIXIT: caching. Every file is sent with `cache-control: no-cache` and
 * an ETag, so the browser keeps a copy but checks it on every page load: an
 * unchanged file costs a round trip and a 304, never a stale copy. That is
 * right while files change under a running server, but slow on a far-away
 * connection, since each level of module imports waits for its own check.
 * When there is a build step, give each file a content hash in its URL and
 * serve it `immutable`, so the browser never checks at all.
 */
export function staticRouteHandler(dir: string): HttpRouteHandler {
  const root = resolve(dir);
  return async (req, args) => {
    const path = args["*"] ?? "";
    if (path.includes("\0") || path.split("/").some((s) => s.startsWith("."))) {
      return notFound();
    }
    const file = resolve(root, path);
    if (!file.startsWith(root + sep)) {
      return notFound();
    }

    // the file's ETag, from its size and modification time: weak, since
    // httpd may gzip the body. Answer 304 if the browser's copy has it.
    let etag: string;
    try {
      const st = await stat(file);
      if (!st.isFile()) {
        return notFound();
      }
      etag = `W/"${st.size.toString(36)}-${Math.trunc(st.mtimeMs).toString(36)}"`;
    } catch (err) {
      if (isNotFound(err)) {
        return notFound();
      }
      throw err;
    }
    const cacheHeaders = { "cache-control": "no-cache", etag };
    if (matchesEtag(req.headers.get("if-none-match"), etag)) {
      return new Response(null, { status: 304, headers: cacheHeaders });
    }

    let bytes: Buffer;
    try {
      bytes = await readFile(file);
    } catch (err) {
      if (isNotFound(err)) {
        return notFound();
      }
      throw err;
    }

    const ext = extname(file).toLowerCase();
    if (ext === ".ts") {
      return new Response(stripTypeScriptTypes(bytes.toString("utf8")), {
        headers: { "content-type": "text/javascript; charset=utf-8", ...cacheHeaders },
      });
    }
    return new Response(new Uint8Array(bytes), {
      headers: { "content-type": contentTypes[ext] ?? "application/octet-stream", ...cacheHeaders },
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

/** Return whether an If-None-Match header names `etag` (compared weakly), or is "*". */
function matchesEtag(header: string | null, etag: string): boolean {
  if (header === null) {
    return false;
  }
  const opaque = (tag: string) => tag.trim().replace(/^W\//, "");
  return header.split(",").some((t) => t.trim() === "*" || opaque(t) === opaque(etag));
}

/** Return whether `err` means there is no file to serve. */
function isNotFound(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "EISDIR" || code === "ENOTDIR";
}

/** Return a 404 response. */
function notFound(): Response {
  return new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
