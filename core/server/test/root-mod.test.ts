// Copyright (c) Novant, LLC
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
import type { CoreContext } from "../src/core-context.ts";
import type { Dx } from "../src/dx.ts";
import type { Log } from "../src/log.ts";
import { ProjCache } from "../src/proj-cache.ts";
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
    server_js: "src/server/demo-server.ts",
  }));
  await writeFile(join(dir, "src/client/demo.ts"), "export default class {}");
  await writeFile(join(dir, "src/client/demo.css"), "@scope (.ext-demo) { h1 { color: red } }");
  await writeFile(join(dir, "src/client/css/more.css"), "");

  // a server side with one route, answering with its context's project
  const extServer = import.meta.resolve("../src/ext-server.ts");
  await mkdir(join(dir, "src/server"), { recursive: true });
  await writeFile(join(dir, "src/server/demo-server.ts"), [
    `import { ExtServer } from ${JSON.stringify(extServer)};`,
    "export default class extends ExtServer {",
    "  routes() {",
    "    return [{ method: \"GET\", path: \"/proj-name\", access: \"read\",",
    "      handler: async (req, args, cx) => Response.json((await cx.proj()).meta.name) }];",
    "  }",
    "}",
  ].join("\n"));
});

afterEach(async () => {
  await rm(extDir, { recursive: true, force: true });
});

/**
 * Return a RootMod serving ext "demo", for project 7, with every request
 * from `u`. With `dxDown`, the dx fails every read, so the
 * project is unavailable; with `authDown`, finding the user
 * fails, so every page does.
 */
async function modAs(u: User, opts: { dxDown?: boolean; authDown?: boolean } = {}): Promise<RootMod> {
  const meta = { id: 7, name: "Test", version: "1", city: "Richmond", tz: "America/New_York", currency: "USD" };
  const dx = {
    reads: 0,
    projMeta: async () => {
      dx.reads++;
      if (opts.dxDown) {
        throw new Error("dx down");
      }
      return meta;
    },
    zones: async () => [],
    spaces: async () => [],
    assets: async () => [],
    sources: async () => [],
    sourceMaps: async () => [],
    values: async (id: string) => [{ id: `${id}.1`, val: 72.5, status: "ok" }],
    typeDefs: async () => {
      if (opts.dxDown) {
        throw new Error("dx down");
      }
      return { zoneTypes: [], spaceTypes: [], spaceProps: [], assetTypes: [], assetProps: [] };
    },
  };
  mods.set(u, dx);
  const log = { warn: () => {} } as unknown as Log;
  const projs = new ProjCache(dx as unknown as Dx, log, { retryGap: 0 });
  const cx = { version: "0.0.0", log, dx, projs } as unknown as CoreContext;
  const ext = await loadExt(extDir, "demo", log);
  const astrad = { cx, exts: [ext] } as unknown as Astrad;
  const currentUser = async () => {
    if (opts.authDown) {
      throw new Error("auth down");
    }
    return u;
  };
  const auth = { currentUser, routes: () => [] } as unknown as Auth;
  return new RootMod(astrad, auth);
}

/** The fake dx of the last RootMod made for each user. */
const mods = new Map<User, { reads: number }>();

/** Return the response `mod` answers GET `path` with; `accept` sets the Accept header. */
function get(mod: RootMod, path: string, accept?: string): Promise<Response> {
  const headers = accept === undefined ? undefined : { accept };
  return mod.service(new Request(`http://astra.test${path}`, { headers }));
}


/** A browser's Accept header when it opens a page. */
const PAGE = "text/html,application/xhtml+xml,*/*;q=0.8";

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

  test("the import map maps the client and shared packages and every module's canonical URL to its versioned URL", async () => {
    const html = await (await get(await modAs(user()), "/proj/7")).text();
    const json = html.match(/<script type="importmap">(.*?)<\/script>/)?.[1] ?? "{}";
    const imports: Record<string, string> = JSON.parse(json).imports;
    assert.match(imports["@astra-obi/client/dom"], /^\/static\/js\/dom.ts\?v=[\w-]+$/);
    assert.equal(imports["/static/js/dom.ts"], imports["@astra-obi/client/dom"]);
    assert.match(imports["@astra-obi/shared/proj"], /^\/static\/shared\/proj.ts\?v=[\w-]+$/);
    assert.equal(imports["/static/shared/proj.ts"], imports["@astra-obi/shared/proj"]);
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
    assert.equal(((await res.json()) as { meta: { name: string } }).meta.name, "Test");
  });

  test("any other project is a 404", async () => {
    const mod = await modAs(user());
    for (const path of ["/proj/8", "/proj/8/app/demo", "/data/proj/8", "/proj/x/app/demo"]) {
      assert.equal((await get(mod, path)).status, 404, path);
    }
  });

  test("an ext's route gets the request's project from its context", async () => {
    const mod = await modAs(user());
    const res = await get(mod, "/data/proj/7/ext/demo/proj-name");
    assert.equal(res.status, 200);
    assert.equal(await res.json(), "Test");
    assert.equal((await get(mod, "/data/proj/8/ext/demo/proj-name")).status, 404);
  });

  test("the old unscoped URLs are gone", async () => {
    const mod = await modAs(user());
    for (const path of ["/app/demo", "/data/proj"]) {
      assert.equal((await get(mod, path)).status, 404, path);
    }
  });
});

describe("RootMod error pages", () => {
  test("a browser opening a URL with no route gets the Not found page", async () => {
    const res = await get(await modAs(user()), "/nope", PAGE);
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") ?? "", /^text\/html/);
    assert.match(await res.text(), /<h1>Page not found<\/h1>/);
  });

  test("a browser opening another project gets the Not found page", async () => {
    const res = await get(await modAs(user()), "/proj/8/app/demo", PAGE);
    assert.equal(res.status, 404);
    assert.match(await res.text(), /<h1>Page not found<\/h1>/);
  });

  test("a fetch with no route gets a bare 404", async () => {
    const res = await get(await modAs(user()), "/data/proj/8", "application/json");
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") ?? "", /^text\/plain/);
  });

  test("a browser opening a page the server fails gets the Error page, with no details", async (t) => {
    t.mock.method(console, "error", () => {});
    const res = await get(await modAs(user(), { authDown: true }), "/", PAGE);
    assert.equal(res.status, 500);
    const html = await res.text();
    assert.match(html, /<h1>Something went wrong<\/h1>/);
    assert.doesNotMatch(html, /auth down/);
  });

  test("a fetch the server fails still throws, for httpd to answer 500", async () => {
    await assert.rejects(get(await modAs(user(), { authDown: true }), "/data/proj/7", "application/json"), /auth down/);
  });
});

describe("RootMod project unavailable", () => {
  test("a fetch gets a 503 saying so", async () => {
    const res = await get(await modAs(user(), { dxDown: true }), "/data/proj/7", "application/json");
    assert.equal(res.status, 503);
    assert.equal(res.headers.get("retry-after"), "30");
    assert.deepEqual(await res.json(), { error: "proj-unavailable" });
  });

  test("a browser gets the Unavailable page, to try the page again", async () => {
    const mod = await modAs(user(), { dxDown: true });
    for (const path of ["/", "/proj/7/app/demo"]) {
      const res = await get(mod, path, PAGE);
      assert.equal(res.status, 503, path);
      const html = await res.text();
      assert.match(html, /<h1>Project data unavailable<\/h1>/);
      assert.match(html, new RegExp(`href="${path}">Try again`));
    }
  });

  test("a page fetched by a script gets the bare 503", async () => {
    const res = await get(await modAs(user(), { dxDown: true }), "/proj/7", "application/json");
    assert.equal(res.status, 503);
  });
});

describe("RootMod project cache", () => {
  test("requests share one read of the project", async () => {
    const u = user();
    const mod = await modAs(u);
    for (const path of ["/", "/proj/7", "/data/proj/7", "/data/proj/7/values?source_id=s.1", "/data/type-defs"]) {
      assert.equal((await get(mod, path)).status, path === "/" ? 302 : 200, path);
    }
    assert.equal(mods.get(u)?.reads, 1);
  });

  test("the type defs, while unavailable, are a 503", async () => {
    const res = await get(await modAs(user(), { dxDown: true }), "/data/type-defs");
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: "proj-unavailable" });
  });
});

describe("RootMod values", () => {
  test("a source's values, by source_id", async () => {
    const mod = await modAs(user());
    const values = await (await get(mod, "/data/proj/7/values?source_id=s.1")).json();
    assert.deepEqual(values, [{ id: "s.1.1", val: 72.5, status: "ok" }]);
  });

  test("without source_id is a 400; another project a 404", async () => {
    const mod = await modAs(user());
    assert.equal((await get(mod, "/data/proj/7/values")).status, 400);
    assert.equal((await get(mod, "/data/proj/8/values?source_id=s.1")).status, 404);
  });
});
