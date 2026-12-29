// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import type { Astrad } from "../src/astrad.ts";
import type { Auth } from "../src/auth.ts";
import { Brand } from "../src/brand.ts";
import { loadApp } from "../src/app-load.ts";
import { RootMod } from "../src/root-mod.ts";
import type { CoreContext } from "../src/core-context.ts";
import { type Dx, DxRequestError } from "../src/dx.ts";
import type { Log } from "../src/log.ts";
import { ProjService } from "../src/proj-service.ts";
import type { User } from "../src/user.ts";
import { user } from "./test-user.ts";
import type { TrendQuery } from "@astra-obi/shared/model";
import { TrendFrame } from "@astra-obi/shared/trend-frame";

let appDir: string;

beforeEach(async () => {
  appDir = await mkdtemp(join(tmpdir(), "astra-root-mod-"));
  const dir = join(appDir, "app-demo");
  await mkdir(join(dir, "src/client/css"), { recursive: true });
  await writeFile(join(dir, "app.json"), JSON.stringify({
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    app: "src/client/demo.ts",
    app_css: ["src/client/demo.css", "src/client/css/more.css"],
    server: "src/server/demo-server.ts",
  }));
  await writeFile(join(dir, "src/client/demo.ts"), "export default class {}");
  await writeFile(join(dir, "src/client/demo.css"), "@scope (.app-demo) { h1 { color: red } }");
  await writeFile(join(dir, "src/client/css/more.css"), "");

  // a server side whose routes answer with its context's
  // project, current values, and trends
  const appServer = import.meta.resolve("../src/app-server.ts");
  await mkdir(join(dir, "src/server"), { recursive: true });
  await writeFile(join(dir, "src/server/demo-server.ts"), [
    `import { AppServer } from ${JSON.stringify(appServer)};`,
    "export default class extends AppServer {",
    "  routes() {",
    "    return [",
    "      { method: \"GET\", path: \"/proj-name\", access: \"read\",",
    "        handler: async (req, args, cx) => Response.json((await cx.proj()).meta.name) },",
    "      { method: \"GET\", path: \"/temps\", access: \"read\",",
    "        handler: async (req, args, cx) => Response.json(await cx.vals([\"s.1\", \"s.2\"], [\"zone_air_temp_sensor\"])) },",
    "      { method: \"GET\", path: \"/week\", access: \"read\",",
    "        handler: async (req, args, cx) => Response.json(await cx.trends({",
    "          pointIds: [\"s.1.1\"], startDate: \"2026-12-14\", endDate: \"2026-12-20\", interval: \"15min\" })) },",
    "    ];",
    "  }",
    "}",
  ].join("\n"));
});

afterEach(async () => {
  await rm(appDir, { recursive: true, force: true });
});

/**
 * Return a RootMod serving app "demo", for project 7, with every request
 * from `u`. With `dxDown`, the dx fails every read, so the
 * project is unavailable; with `authDown`, finding the user
 * fails, so every page does. With `other`, it serves project 9
 * too, after 7, whose dx is "up" or "down". With `brand`, its
 * pages are marked with that, not Astra's own.
 */
async function modAs(
  u: User,
  opts: { dxDown?: boolean; authDown?: boolean; other?: "up" | "down"; brand?: Brand } = {},
): Promise<RootMod> {
  const dx = fakeDx({ id: 7, name: "Test" }, opts.dxDown ?? false, 72.5);
  const dxs = [dx as unknown as Dx];
  if (opts.other !== undefined) {
    const other = fakeDx({ id: 9, name: "Other" }, opts.other === "down", 60);
    dxs.push(other as unknown as Dx);
  }
  mods.set(u, dx);
  const log = { warn: () => {} } as unknown as Log;
  const projs = new ProjService(dxs, log, { retryGap: 0 });
  const cx = { version: "0.0.0", log, projs } as unknown as CoreContext;
  const app = await loadApp(appDir, "demo", log);
  const astrad = { cx, apps: [app], brand: opts.brand ?? Brand.of() } as unknown as Astrad;
  const currentUser = async () => {
    if (opts.authDown) {
      throw new Error("auth down");
    }
    return u;
  };
  const auth = { currentUser, routes: () => [] } as unknown as Auth;
  return new RootMod(astrad, auth);
}

/**
 * Return a fake dx of project `proj`, failing every read if
 * `down`, whose points' values are all `val`.
 */
function fakeDx(proj: { id: number; name: string }, down: boolean, val: number) {
  const meta = { ...proj, version: "1", city: "Richmond", tz: "America/New_York", currency: "USD", localeTempUnit: "F" };
  const dx = {
    reads: 0,
    projMeta: async () => {
      dx.reads++;
      if (down) {
        throw new Error("dx down");
      }
      return meta;
    },
    zones: async () => [],
    spaces: async () => [],
    systems: async () => [],
    assets: async () => [],
    sources: async () => [],
    sourceMaps: async () => [],
    vals: async (sourceIds: readonly string[], pointTypes?: readonly string[]) => {
      dx.valReads.push(pointTypes === undefined ? { sourceIds } : { sourceIds, pointTypes });
      return sourceIds.map((id) => ({ id: `${id}.1`, val, status: "ok" }));
    },
    trends: async (query: TrendQuery) => {
      dx.trendQueries.push(query);
      if (query.startDate === "2001-01-01") {
        throw new DxRequestError("too long ago");
      }
      return new TrendFrame({
        start: 0, end: 1, interval: "1hr", aggregate: "mean", ts: [0], pointIds: ["s.1.1"], vals: { "s.1.1": [val] },
      });
    },
    trendQueries: [] as TrendQuery[],
    valReads: [] as ValRead[],
    findings: async (startMonth: string, endMonth: string) => {
      dx.findingMonths.push([startMonth, endMonth]);
      if (startMonth === "2001-01") {
        throw new DxRequestError("too long ago");
      }
      return [{ id: "f.1", inspector: "skyspark", rule: "heat_cool", month: startMonth, title: "Heat and cool" }];
    },
    findingMonths: [] as [string, string][],
    typeDefs: async () => {
      if (down) {
        throw new Error("dx down");
      }
      return {
        zoneTypes: [], spaceTypes: [], spaceProps: [],
        systemTypes: [], systemProps: [], assetTypes: [], assetProps: [],
      };
    },
  };
  return dx;
}

/** The fake dx of the last RootMod made for each user. */
const mods = new Map<User, {
  reads: number; trendQueries: TrendQuery[]; valReads: ValRead[]; findingMonths: [string, string][];
}>();

/**
 * A read of a fake dx's values: the sources, and the point
 * types, if any.
 */
interface ValRead {
  /** The sources read. */
  sourceIds: readonly string[];

  /** The point types read, if only some. */
  pointTypes?: readonly string[];
}

/** Return the response `mod` answers GET `path` with; `accept` sets the Accept header. */
function get(mod: RootMod, path: string, accept?: string): Promise<Response> {
  const headers = accept === undefined ? undefined : { accept };
  return mod.service(new Request(`http://astra.test${path}`, { headers }));
}


/** A browser's Accept header when it opens a page. */
const PAGE = "text/html,application/xhtml+xml,*/*;q=0.8";

describe("RootMod app client files", () => {
  test("the index page links each stylesheet of an app the user can read", async () => {
    const html = await (await get(await modAs(user()), "/proj/7/app/demo")).text();
    assert.match(html, /<link rel="modulepreload" href="\/static\/app\/demo\/demo.ts\?v=[\w-]+">/);
    assert.match(html, /<link rel="stylesheet" href="\/static\/app\/demo\/demo.css\?v=[\w-]+">/);
    assert.match(html, /<link rel="stylesheet" href="\/static\/app\/demo\/css\/more.css\?v=[\w-]+">/);
    assert.match(html, /"appJs":"\/static\/app\/demo\/demo.ts"/);
  });

  test("the index page leaves out the stylesheets of an app the user cannot read", async () => {
    const mod = await modAs(user({ grants: { demo: "deny" } }));
    const html = await (await get(mod, "/proj/7")).text();
    assert.doesNotMatch(html, /\/static\/app\/demo\//);
  });

  test("the head's tags carry each file's version, which changes with the file", async () => {
    const mod = await modAs(user());
    const before = await (await get(mod, "/proj/7")).text();
    assert.match(before, /<script type="module">import "\/static\/js\/astra-ui.ts";<\/script>/);
    assert.match(before, /<link rel="stylesheet" href="\/static\/css\/shell.css\?v=[\w-]+">/);

    const css = join(appDir, "app-demo/src/client/demo.css");
    await writeFile(css, "/* changed */");
    await utimes(css, new Date(), new Date(Date.now() + 5000));
    const after = await (await get(mod, "/proj/7")).text();
    const url = (html: string) => html.match(/href="(\/static\/app\/demo\/demo.css\?v=[^"]+)"/)?.[1];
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
    assert.match(imports["/static/app/demo/demo.ts"], /^\/static\/app\/demo\/demo.ts\?v=[\w-]+$/);
    assert.equal(imports["/static/app/demo/demo.css"], undefined);
  });

  test("a stylesheet is served as CSS", async () => {
    const res = await get(await modAs(user()), "/static/app/demo/demo.css");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /^text\/css/);
    assert.match(await res.text(), /@scope \(\.app-demo\)/);
  });
});

describe("RootMod project URLs", () => {
  test("/ redirects to the first project", async () => {
    const res = await get(await modAs(user()), "/");
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "/proj/7");
  });

  test("a project's pages and data answer for a project served", async () => {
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

  test("an app's route gets the request's project from its context", async () => {
    const mod = await modAs(user());
    const res = await get(mod, "/app/demo/proj/7/proj-name");
    assert.equal(res.status, 200);
    assert.equal(await res.json(), "Test");
    assert.equal((await get(mod, "/app/demo/proj/8/proj-name")).status, 404);
  });

  test("an app's route reads current values through its context", async () => {
    const u = user();
    const res = await get(await modAs(u), "/app/demo/proj/7/temps");
    assert.deepEqual(await res.json(), [
      { id: "s.1.1", val: 72.5, status: "ok" },
      { id: "s.2.1", val: 72.5, status: "ok" },
    ]);
    assert.deepEqual(mods.get(u)?.valReads, [{ sourceIds: ["s.1", "s.2"], pointTypes: ["zone_air_temp_sensor"] }]);
  });

  test("an app's route reads trends through its context", async () => {
    const u = user();
    const res = await get(await modAs(u), "/app/demo/proj/7/week");
    assert.deepEqual(((await res.json()) as { vals: unknown }).vals, { "s.1.1": [72.5] });
    assert.deepEqual(mods.get(u)?.trendQueries, [
      { pointIds: ["s.1.1"], startDate: "2026-12-14", endDate: "2026-12-20", interval: "15min" },
    ]);
  });

  test("the old unscoped URLs are gone", async () => {
    const mod = await modAs(user());
    for (const path of ["/app/demo", "/data/proj"]) {
      assert.equal((await get(mod, path)).status, 404, path);
    }
  });
});

describe("RootMod projects", () => {
  test("lists each project served, in order", async () => {
    const res = await get(await modAs(user(), { other: "up" }), "/data/projs");
    assert.deepEqual(await res.json(), [
      { id: 7, name: "Test", city: "Richmond" },
      { id: 9, name: "Other", city: "Richmond" },
    ]);
  });

  test("each project's pages and data come from its own dx", async () => {
    const mod = await modAs(user(), { other: "up" });
    assert.equal((await get(mod, "/proj/9/app/demo")).status, 200);
    assert.equal(await (await get(mod, "/app/demo/proj/9/proj-name")).json(), "Other");
    assert.equal(((await (await get(mod, "/app/demo/proj/9/temps")).json()) as { val: number }[])[0].val, 60);
    const vals = await (await get(mod, "/data/proj/9/vals?source_ids=s.1")).json();
    assert.deepEqual(vals, [{ id: "s.1.1", val: 60, status: "ok" }]);
    const trends = await (await get(mod, "/data/proj/9/trends?point_ids=s.1.1&start_date=2026-12-17")).json();
    assert.deepEqual((trends as { vals: unknown }).vals, { "s.1.1": [60] });
    assert.equal((await get(mod, "/proj/8")).status, 404);
  });

  test("one that cannot be read leaves the others served", async () => {
    const mod = await modAs(user(), { other: "down" });
    assert.equal((await get(mod, "/proj/7")).status, 200);
    assert.deepEqual(await (await get(mod, "/data/projs")).json(), [{ id: 7, name: "Test", city: "Richmond" }]);
    assert.equal((await get(mod, "/")).headers.get("location"), "/proj/7");
  });

  test("while one cannot be read, an unknown project may be it: 503, not 404", async () => {
    const res = await get(await modAs(user(), { other: "down" }), "/data/proj/9", "application/json");
    assert.equal(res.status, 503);
  });

  test("/ goes to the next project if the first cannot be read", async () => {
    const res = await get(await modAs(user(), { dxDown: true, other: "up" }), "/");
    assert.equal(res.headers.get("location"), "/proj/9");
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

describe("RootMod brand", () => {
  test("pages show the brand's name and favicon, and the client gets its artwork", async () => {
    const mod = await modAs(user(), { brand: Brand.of({ name: "Kestrel" }) });
    const html = await (await get(mod, "/proj/7/app/demo", PAGE)).text();
    assert.match(html, /<title>Kestrel<\/title>/);
    assert.match(html, /<link rel="icon" href="\/static\/brand\/favicon.svg">/);
    assert.match(html, /"brand":\{"name":"Kestrel","logo":\{"light":"\/static\/brand\/logo-light.svg"/);
    assert.match(await (await get(mod, "/nope", PAGE)).text(), /<title>Page not found - Kestrel<\/title>/);
  });

  test("its images are served at their URLs", async () => {
    const res = await get(await modAs(user(), { brand: Brand.of({ name: "Kestrel" }) }), "/static/brand/signin-light.png");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/png");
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
    for (const path of ["/", "/proj/7", "/data/proj/7", "/data/proj/7/vals?source_ids=s.1", "/data/type-defs"]) {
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

describe("RootMod vals", () => {
  test("the values of several sources, in one read of the dx", async () => {
    const u = user();
    const mod = await modAs(u);
    const vals = await (await get(mod, "/data/proj/7/vals?source_ids=s.1,s.2")).json();
    assert.deepEqual(vals, [
      { id: "s.1.1", val: 72.5, status: "ok" },
      { id: "s.2.1", val: 72.5, status: "ok" },
    ]);
    assert.deepEqual(mods.get(u)?.valReads, [{ sourceIds: ["s.1", "s.2"] }]);
  });

  test("only the point types asked for, if any", async () => {
    const u = user();
    const mod = await modAs(u);
    await get(mod, "/data/proj/7/vals?source_ids=s.1&point_types=zone_air_temp_sensor,zone_co2_sensor");
    assert.deepEqual(mods.get(u)?.valReads, [
      { sourceIds: ["s.1"], pointTypes: ["zone_air_temp_sensor", "zone_co2_sensor"] },
    ]);
  });

  test("without source_ids is a 400; another project a 404", async () => {
    const mod = await modAs(user());
    assert.equal((await get(mod, "/data/proj/7/vals")).status, 400);
    assert.equal((await get(mod, "/data/proj/7/vals?source_ids=")).status, 400);
    assert.equal((await get(mod, "/data/proj/8/vals?source_ids=s.1")).status, 404);
  });
});

describe("RootMod trends", () => {
  test("the trend data a query asks for, from the dx", async () => {
    const u = user();
    const mod = await modAs(u);
    const res = await get(mod, "/data/proj/7/trends?point_ids=s.1.1,s.1.2&start_date=2026-12-16&end_date=2026-12-17&interval=1hr&aggregate=max");
    assert.equal(res.status, 200);
    assert.deepEqual(((await res.json()) as { vals: unknown }).vals, { "s.1.1": [72.5] });
    assert.deepEqual(mods.get(u)?.trendQueries, [{
      pointIds: ["s.1.1", "s.1.2"], startDate: "2026-12-16", endDate: "2026-12-17", interval: "1hr", aggregate: "max",
    }]);
  });

  test("end_date is start_date, and interval and aggregate auto, if none", async () => {
    const u = user();
    const mod = await modAs(u);
    await get(mod, "/data/proj/7/trends?point_ids=s.1.1&start_date=2026-12-17");
    assert.deepEqual(mods.get(u)?.trendQueries, [{
      pointIds: ["s.1.1"], startDate: "2026-12-17", endDate: "2026-12-17", interval: "auto", aggregate: "auto",
    }]);
  });

  test("a bad query is a 400 saying why, not asked of the dx", async () => {
    const u = user();
    const mod = await modAs(u);
    const why = async (query: string) => {
      const res = await get(mod, `/data/proj/7/trends?${query}`);
      assert.equal(res.status, 400);
      return res.text();
    };
    assert.match(await why("start_date=2026-12-17"), /point_ids required/);
    assert.match(await why("point_ids=s.1.1"), /start_date must be a day/);
    assert.match(await why("point_ids=s.1.1&start_date=2026-02-30"), /start_date must be a day/);
    assert.match(await why("point_ids=s.1.1&start_date=2026-12-17&end_date=2026-12-16"), /before start_date/);
    assert.match(await why("point_ids=s.1.1&start_date=2026-12-17&interval=2hr"), /interval must be one of/);
    assert.match(await why("point_ids=s.1.1&start_date=2026-12-17&aggregate=avg"), /aggregate must be one of/);
    assert.deepEqual(mods.get(u)?.trendQueries, []);
  });

  test("a query the dx refuses is a 400 with its reason; another project a 404", async () => {
    const mod = await modAs(user());
    const res = await get(mod, "/data/proj/7/trends?point_ids=s.1.1&start_date=2001-01-01");
    assert.equal(res.status, 400);
    assert.equal(await res.text(), "too long ago");
    assert.equal((await get(mod, "/data/proj/8/trends?point_ids=s.1.1&start_date=2026-12-17")).status, 404);
  });
});

describe("RootMod findings", () => {
  test("the findings of the months a query asks for, from the dx", async () => {
    const u = user();
    const mod = await modAs(u);
    const res = await get(mod, "/data/proj/7/findings?start_month=2026-10&end_month=2026-12");
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { id: string }[])[0]?.id, "f.1");
    await get(mod, "/data/proj/7/findings?start_month=2026-11");
    assert.deepEqual(mods.get(u)?.findingMonths, [["2026-10", "2026-12"], ["2026-11", "2026-11"]]);
  });

  test("a bad query is a 400 saying why, not asked of the dx; another project a 404", async () => {
    const u = user();
    const mod = await modAs(u);
    const why = async (query: string) => {
      const res = await get(mod, `/data/proj/7/findings?${query}`);
      assert.equal(res.status, 400);
      return res.text();
    };
    assert.match(await why(""), /start_month must be a month/);
    assert.match(await why("start_month=2026-13"), /start_month must be a month/);
    assert.match(await why("start_month=2026-11&end_month=2026-1"), /end_month must be a month/);
    assert.match(await why("start_month=2026-11&end_month=2026-10"), /before start_month/);
    assert.deepEqual(mods.get(u)?.findingMonths, []);
    assert.equal((await get(mod, "/data/proj/8/findings?start_month=2026-11")).status, 404);
  });

  test("a query the dx refuses is a 400 with its reason", async () => {
    const mod = await modAs(user());
    const res = await get(mod, "/data/proj/7/findings?start_month=2001-01");
    assert.equal(res.status, 400);
    assert.equal(await res.text(), "too long ago");
  });
});
