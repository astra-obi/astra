// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { iconRouteHandler } from "../src/icon-handler.ts";
import type { HttpRouteHandler } from "../src/http-route.ts";

let dir: string;
let handler: HttpRouteHandler;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), "astra-icons-"));
  await mkdir(join(dir, "tabler"));
  await mkdir(join(dir, "astra"));
  await writeFile(join(dir, "tabler/tabler-nodes-outline.json"), JSON.stringify({
    "chevron-right": [["path", { d: "M9 6l6 6l-6 6" }]],
    "dot": [["circle", { cx: "12", cy: "12", r: "1", fill: "currentColor" }], ["script", {}]],
  }));
  await writeFile(join(dir, "astra/astra-nodes.json"), JSON.stringify({
    "vav-box": [["line", { x1: "1", y1: "2", x2: "3", y2: "4", style: "stroke: var(--icon-accent, currentColor)" }]],
  }));
  handler = iconRouteHandler(dir);
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Return the response to GET icon `path`, with `headers`. */
async function get(path: string, headers: Record<string, string> = {}): Promise<Response> {
  return handler(new Request(`http://astra.test/static/icons/${path}`, { headers }), { "*": path });
}

describe("iconRouteHandler", () => {
  test("a Tabler icon is its shapes in a symbol", async () => {
    const res = await get("chevron-right.svg");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/svg+xml");
    assert.equal(await res.text(),
      `<svg xmlns="http://www.w3.org/2000/svg"><symbol id="i" viewBox="0 0 24 24"><path d="M9 6l6 6l-6 6"/></symbol></svg>`);
  });

  test("an Astra icon is served the same way", async () => {
    const text = await (await get("vav-box.svg")).text();
    assert.match(text, /<line x1="1" y1="2" x2="3" y2="4" style="stroke: var\(--icon-accent, currentColor\)"\/>/);
  });

  test("only shapes are sent", async () => {
    const text = await (await get("dot.svg")).text();
    assert.match(text, /<circle cx="12" cy="12" r="1" fill="currentColor"\/><\/symbol>/);
  });

  test("an unknown icon, or a bad name, is a 404", async () => {
    assert.equal((await get("nope.svg")).status, 404);
    assert.equal((await get("chevron-right")).status, 404);
    assert.equal((await get("../tabler/tabler-nodes-outline.json")).status, 404);
  });

  test("an icon is sent with no-cache and an ETag, and a match is a 304", async () => {
    const res = await get("chevron-right.svg");
    assert.equal(res.headers.get("cache-control"), "no-cache");
    const etag = res.headers.get("etag")!;
    assert.match(etag, /^"[\w-]+"$/);
    const again = await get("chevron-right.svg", { "if-none-match": etag });
    assert.equal(again.status, 304);
  });
});
