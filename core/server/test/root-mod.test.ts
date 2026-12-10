// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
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

/** Return a RootMod serving ext "demo", for project 7, with every request from `u`. */
async function modAs(u: User): Promise<RootMod> {
  const meta = { id: 7, name: "Test", city: "Richmond", tz: "America/New_York" };
  const dx = {
    projMeta: async () => meta,
    proj: async () => ({ ...meta, currency: "USD", zones: [], spaces: [], assets: [], sources: [] }),
  };
  const cx = { version: "0.0.0", dx } as unknown as ServerContext;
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
    const html = await (await get(await modAs(user()), "/proj/7/app/demo")).text();
    assert.match(html, /<link rel="modulepreload" href="\/static\/ext\/demo\/demo.ts\?v=[\w-]+">/);
    assert.match(html, /<link rel="stylesheet" href="\/static\/ext\/demo\/demo.css\?v=[\w-]+">/);
    assert.match(html, /<link rel="stylesheet" href="\/static\/ext\/demo\/css\/more.css\?v=[\w-]+">/);
    assert.match(html, /"clientJs":"\/static\/ext\/demo\/demo.ts"/);
  });

  test("the index page leaves out the stylesheets of an ext the user cannot read", async () => {
    const mod = await modAs(user({ grants: { demo: "deny" } }));
    const html = await (await get(mod, "/proj/7")).text();
    assert.doesNotMatch(html, /\/static\/ext\/demo\//);
  });

  test("the head's tags carry each file's version, which changes with the file", async () => {
    const mod = await modAs(user());
    const before = await (await get(mod, "/proj/7")).text();
    assert.match(before, /<script type="module">import "\/static\/js\/astra-ui.ts";<\/script>/);
    assert.match(before, /<link rel="stylesheet" href="\/static\/css\/shell.css\?v=[\w-]+">/);

    const css = join(extDir, "ext-demo/src/client/demo.css");
    await writeFile(css, "/* changed */");
    await utimes(css, new Date(), new Date(Date.now() + 5000));
    const after = await (await get(mod, "/proj/7")).text();
    const url = (html: string) => html.match(/href="(\/static\/ext\/demo\/demo.css\?v=[^"]+)"/)?.[1];
    assert.ok(url(before));
    assert.notEqual(url(after), url(before));
  });

  test("the import map maps the client package and every module's canonical URL to its versioned URL", async () => {
    const html = await (await get(await modAs(user()), "/proj/7")).text();
    const json = html.match(/<script type="importmap">(.*?)<\/script>/)?.[1] ?? "{}";
    const imports: Record<string, string> = JSON.parse(json).imports;
    assert.match(imports["@astra-obi/client/dom"], /^\/static\/js\/dom.ts\?v=[\w-]+$/);
    assert.equal(imports["/static/js/dom.ts"], imports["@astra-obi/client/dom"]);
    assert.match(imports["/static/js/astra-ui.ts"], /^\/static\/js\/astra-ui.ts\?v=[\w-]+$/);
    assert.match(imports["/static/ext/demo/demo.ts"], /^\/static\/ext\/demo\/demo.ts\?v=[\w-]+$/);
    assert.equal(imports["/static/ext/demo/demo.css"], undefined);
  });

  test("a stylesheet is served as CSS", async () => {
    const res = await get(await modAs(user()), "/static/ext/demo/demo.css");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /^text\/css/);
    assert.match(await res.text(), /@scope \(\.ext-demo\)/);
  });
});

describe("RootMod project URLs", () => {
  test("/ redirects to the dx's project", async () => {
    const res = await get(await modAs(user()), "/");
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "/proj/7");
  });

  test("a project's pages and data answer for the dx's project", async () => {
    const mod = await modAs(user());
    assert.equal((await get(mod, "/proj/7")).status, 200);
    assert.equal((await get(mod, "/proj/7/app/demo/zones/z.1")).status, 200);
    const res = await get(mod, "/data/proj/7");
    assert.equal(res.status, 200);
    assert.equal((await res.json()).name, "Test");
  });

  test("any other project is a 404", async () => {
    const mod = await modAs(user());
    for (const path of ["/proj/8", "/proj/8/app/demo", "/data/proj/8", "/proj/x/app/demo"]) {
      assert.equal((await get(mod, path)).status, 404, path);
    }
  });

  test("the old unscoped URLs are gone", async () => {
    const mod = await modAs(user());
    for (const path of ["/app/demo", "/data/proj"]) {
      assert.equal((await get(mod, path)).status, 404, path);
    }
  });
});
