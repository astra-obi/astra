// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import type { Astrad } from "../src/astrad.ts";
import type { Auth } from "../src/auth.ts";
import { loadExt } from "../src/ext-load.ts";
import { RootMod } from "../src/root-mod.ts";
import type { ServerContext } from "../src/server-context.ts";
import type { User } from "../src/user.ts";
import { user } from "./test-user.ts";

let extDir: string;

beforeEach(async () => {
  extDir = await mkdtemp(join(tmpdir(), "astra-root-mod-"));
  const dir = join(extDir, "ext-demo");
  await mkdir(join(dir, "src/client/css"), { recursive: true });
  await writeFile(join(dir, "ext.json"), JSON.stringify({
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    client_js: "src/client/demo.ts",
    client_css: ["src/client/demo.css", "src/client/css/more.css"],
  }));
  await writeFile(join(dir, "src/client/demo.ts"), "export default class {}");
  await writeFile(join(dir, "src/client/demo.css"), "@scope (.ext-demo) { h1 { color: red } }");
  await writeFile(join(dir, "src/client/css/more.css"), "");
});

afterEach(async () => {
  await rm(extDir, { recursive: true, force: true });
});

/** Return a RootMod serving ext "demo", with every request from `u`. */
async function modAs(u: User): Promise<RootMod> {
  const cx = { version: "0.0.0" } as ServerContext;
  const ext = await loadExt(extDir, "demo", cx);
  const astrad = { cx, exts: [ext] } as unknown as Astrad;
  const auth = { currentUser: async () => u, routes: () => [] } as unknown as Auth;
  return new RootMod(astrad, auth);
}

/** Return the response `mod` answers GET `path` with. */
function get(mod: RootMod, path: string): Promise<Response> {
  return mod.service(new Request(`http://astra.test${path}`));
}

describe("RootMod ext client files", () => {
  test("the index page links each stylesheet of an ext the user can read", async () => {
    const html = await (await get(await modAs(user()), "/app/demo")).text();
    assert.match(html, /<link rel="modulepreload" href="\/static\/ext\/demo\/demo.ts">/);
    assert.match(html, /<link rel="stylesheet" href="\/static\/ext\/demo\/demo.css">/);
    assert.match(html, /<link rel="stylesheet" href="\/static\/ext\/demo\/css\/more.css">/);
    assert.match(html, /"clientJs":"\/static\/ext\/demo\/demo.ts"/);
  });

  test("the index page leaves out the stylesheets of an ext the user cannot read", async () => {
    const mod = await modAs(user({ grants: { demo: "deny" } }));
    const html = await (await get(mod, "/")).text();
    assert.doesNotMatch(html, /\/static\/ext\/demo\//);
  });

  test("a stylesheet is served as CSS", async () => {
    const res = await get(await modAs(user()), "/static/ext/demo/demo.css");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /^text\/css/);
    assert.match(await res.text(), /@scope \(\.ext-demo\)/);
  });
});
