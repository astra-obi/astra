// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Icon handler: serves each icon as an SVG file (see
// core/client/icons/README.md)
//
//   GET /static/icons/{name}.svg
//
// The icons are Tabler's and Astra's own, each a list of shapes
// in core/client/icons, read once, at startup. A file holds just
// the shapes, in <symbol id="i">, for the client's
// <svg><use href=".../{name}.svg#i"/></svg> (icon.ts): the svg's
// CSS sets the stroke, which the shapes inherit, so the page
// sets an icon's color, not the file.
//

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { HttpRouteHandler } from "./http-route.ts";

/** An icon's shapes: each its tag and attributes. */
type IconNodes = [tag: string, attrs: Record<string, string>][];

/**
 * A handler serving the icons in `dir`, for a route whose path
 * ends in `*`: with path "/static/icons/*", GET
 * /static/icons/bolt.svg answers icon "bolt". An unknown icon
 * is a 404. Start reading the icons now; throw on the first
 * request if they could not be read.
 */
export function iconRouteHandler(dir: string): HttpRouteHandler {
  const icons = readIcons(dir);
  icons.catch(() => {}); // reported by the request that awaits it
  return async (req, args) => {
    const name = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.svg$/.exec(args["*"] ?? "")?.[1];
    const nodes = name === undefined ? undefined : (await icons).get(name);
    if (nodes === undefined) {
      return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    const svg = iconSvg(nodes);
    const etag = `"${createHash("sha1").update(svg).digest("base64url").slice(0, 16)}"`;
    const headers = { "cache-control": "no-cache", etag };
    if (req.headers.get("if-none-match")?.split(",").some((t) => t.trim().replace(/^W\//, "") === etag)) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(svg, { headers: { "content-type": "image/svg+xml", ...headers } });
  };
}

/** Return the SVG file of an icon's `nodes`. */
export function iconSvg(nodes: IconNodes): string {
  const shapes = nodes
    .filter(([tag]) => SHAPES.has(tag))
    .map(([tag, attrs]) => {
      const list = Object.entries(attrs)
        .filter(([k]) => /^[a-z][a-z0-9-]*$/.test(k))
        .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
        .join("");
      return `<${tag}${list}/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg"><symbol id="i" viewBox="0 0 24 24">${shapes}</symbol></svg>`;
}

/** Return the icons in `dir` by name: Tabler's, then Astra's. */
async function readIcons(dir: string): Promise<Map<string, IconNodes>> {
  const read = async (file: string) =>
    Object.entries(JSON.parse(await readFile(join(dir, file), "utf8")) as Record<string, IconNodes>);
  const [tabler, astra] = await Promise.all([
    read("tabler/tabler-nodes-outline.json"),
    read("astra/astra-nodes.json"),
  ]);
  return new Map([...tabler, ...astra]);
}

/** The shapes an icon may have; anything else is dropped. */
const SHAPES = new Set(["path", "line", "circle", "ellipse", "rect", "polyline", "polygon"]);

/** Return `s` escaped for an XML attribute value. */
function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
