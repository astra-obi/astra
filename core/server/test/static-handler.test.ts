// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { staticRouteHandler } from "../src/static-handler.ts";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "astra-static-"));
  await writeFile(join(dir, "a.css"), "h1 { color: red }");
  await writeFile(join(dir, "m.ts"), "const x: number = 1; export default x;");
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Return the response to GET `path` from a handler serving `dir`, with `headers`. */
async function get(path: string, headers: Record<string, string> = {}): Promise<Response> {
  const handler = staticRouteHandler(dir);
  return handler(new Request(`http://astra.test/static/${path}`, { headers }), { "*": path });
}

describe("staticRouteHandler caching", () => {
  test("a file is sent with no-cache and an ETag", async () => {
    const res = await get("a.css");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-cache");
    assert.match(res.headers.get("etag") ?? "", /^W\/".+"$/);
    assert.equal(await res.text(), "h1 { color: red }");
  });

  test("a .ts file is sent as JS, with an ETag", async () => {
    const res = await get("m.ts");
    assert.match(res.headers.get("content-type") ?? "", /^text\/javascript/);
    assert.ok(res.headers.get("etag"));
    assert.doesNotMatch(await res.text(), /: number/);
  });

  test("an unchanged file is a 304, with no body", async () => {
    const etag = (await get("a.css")).headers.get("etag") ?? "";
    for (const header of [etag, etag.replace(/^W\//, ""), `"other", ${etag}`, "*"]) {
      const res = await get("a.css", { "if-none-match": header });
      assert.equal(res.status, 304, header);
      assert.equal(res.headers.get("etag"), etag);
      assert.equal(await res.text(), "");
    }
  });

  test("a changed file is sent again, with a new ETag", async () => {
    const etag = (await get("a.css")).headers.get("etag") ?? "";
    await writeFile(join(dir, "a.css"), "h1 { color: blue }");
    await utimes(join(dir, "a.css"), new Date(), new Date(Date.now() + 5000));
    const res = await get("a.css", { "if-none-match": etag });
    assert.equal(res.status, 200);
    assert.notEqual(res.headers.get("etag"), etag);
    assert.equal(await res.text(), "h1 { color: blue }");
  });

  test("a missing file or a folder is a 404", async () => {
    assert.equal((await get("nope.css")).status, 404);
    assert.equal((await get("")).status, 404);
  });
});
