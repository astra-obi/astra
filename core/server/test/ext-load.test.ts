// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { loadExt } from "../src/ext-load.ts";
import type { ServerContext } from "../src/server-context.ts";

// loadExt only hands the context to the ext's ExtServer
const cx = {} as ServerContext;

let extDir: string;

beforeEach(async () => {
  extDir = await mkdtemp(join(tmpdir(), "astra-ext-load-"));
});

afterEach(async () => {
  await rm(extDir, { recursive: true, force: true });
});

/** Write ext "demo": its ext.json with `fields` added, and each of `files` (empty). */
async function writeExt(fields: Record<string, unknown>, files: string[] = []): Promise<void> {
  const dir = join(extDir, "ext-demo");
  await mkdir(dir, { recursive: true });
  const json = { id: "demo", name: "Demo", version: "1.0.0", ...fields };
  await writeFile(join(dir, "ext.json"), JSON.stringify(json));
  for (const f of files) {
    await mkdir(dirname(join(dir, f)), { recursive: true });
    await writeFile(join(dir, f), "");
  }
}

/** Assert that loading ext "demo" fails with a message matching `re`. */
async function assertBad(re: RegExp): Promise<void> {
  await assert.rejects(loadExt(extDir, "demo", cx), re);
}

describe("loadExt client files", () => {
  test("loads client_js and client_css", async () => {
    await writeExt(
      { client_js: "src/client/demo.ts", client_css: ["src/client/demo.css", "src/client/css/more.css"] },
      ["src/client/demo.ts", "src/client/demo.css", "src/client/css/more.css"],
    );
    const ext = await loadExt(extDir, "demo", cx);
    assert.equal(ext.clientJs, "src/client/demo.ts");
    assert.deepEqual(ext.clientCss, ["src/client/demo.css", "src/client/css/more.css"]);
  });

  test("no client files", async () => {
    await writeExt({});
    const ext = await loadExt(extDir, "demo", cx);
    assert.equal(ext.clientJs, undefined);
    assert.deepEqual(ext.clientCss, []);
  });

  test("refuses the old client and server fields", async () => {
    await writeExt({ client: "src/client/demo.ts" }, ["src/client/demo.ts"]);
    await assertBad(/unknown field "client"/);
  });

  test("refuses client_css that is not a list", async () => {
    await writeExt({ client_js: "src/client/demo.ts", client_css: "src/client/demo.css" },
      ["src/client/demo.ts", "src/client/demo.css"]);
    await assertBad(/client_css must be a list/);
  });

  test("refuses client_css without client_js", async () => {
    await writeExt({ client_css: ["src/client/demo.css"] }, ["src/client/demo.css"]);
    await assertBad(/client_css needs a client_js/);
  });

  test("refuses client_css outside the client's folder", async () => {
    await writeExt({ client_js: "src/client/demo.ts", client_css: ["src/demo.css"] },
      ["src/client/demo.ts", "src/demo.css"]);
    await assertBad(/client_css must be in the client's folder/);
  });

  test("refuses a missing client file", async () => {
    await writeExt({ client_js: "src/client/demo.ts", client_css: ["src/client/demo.css"] },
      ["src/client/demo.ts"]);
    await assertBad(/no such file: src\/client\/demo.css/);
  });

  test("refuses server_js in the client's folder", async () => {
    await writeExt({ client_js: "src/client/demo.ts", server_js: "src/client/server.ts" },
      ["src/client/demo.ts", "src/client/server.ts"]);
    await assertBad(/server_js must not be in the client's folder/);
  });
});
