// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { HttpMod } from "../src/http-mod.ts";
import type { HttpRoute } from "../src/http-route.ts";
import type { User } from "../src/user.ts";
import { user } from "./test-user.ts";

const ok = () => new Response("ok");

const routes: HttpRoute[] = [
  { method: "GET",    path: "/open",       access: "public",  handler: ok },
  { method: "GET",    path: "/core",       access: "read",    handler: ok },
  { method: "GET",    path: "/hello/x",    access: "read",    app: "hello", handler: ok },
  { method: "POST",   path: "/hello/fan",  access: "control", app: "hello", handler: ok },
  { method: "GET",    path: "/settings",   access: "admin",   handler: ok },
  { method: "POST",   path: "/open",       access: "public",  handler: ok },
  { method: "DELETE", path: "/open",       access: "public",  handler: ok },
];

/** Return a mod whose requests are all from `u` (undefined: signed out). */
function modAs(u: User | undefined): HttpMod {
  return new HttpMod(routes, { currentUser: async () => u });
}

/** Return the status `mod` answers `method path` with, and `headers`. */
async function status(mod: HttpMod, method: string, path: string, headers: Record<string, string> = {}) {
  const res = await mod.service(new Request(`http://astra.test${path}`, { method, headers }));
  return res.status;
}

describe("HttpMod access", () => {
  test("a public route answers anyone", async () => {
    assert.equal(await status(modAs(undefined), "GET", "/open"), 200);
  });

  test("anything else is 401 when signed out", async () => {
    for (const path of ["/core", "/hello/x", "/settings"]) {
      assert.equal(await status(modAs(undefined), "GET", path), 401, path);
    }
  });

  test("without currentUser, no one is signed in", async () => {
    const mod = new HttpMod(routes);
    assert.equal(await status(mod, "GET", "/open"), 200);
    assert.equal(await status(mod, "GET", "/core"), 401);
  });

  test("a signed-in user without the level is 403", async () => {
    const reader = modAs(user({ defaultLevel: "read", grants: { hello: "read" } }));
    assert.equal(await status(reader, "GET", "/core"), 200);
    assert.equal(await status(reader, "GET", "/hello/x"), 200);
    assert.equal(await status(reader, "POST", "/hello/fan"), 403);
    assert.equal(await status(reader, "GET", "/settings"), 403);
  });

  test("an app's routes are checked against the user's level on that app", async () => {
    const operator = modAs(user({ grants: { hello: "control" } }));
    assert.equal(await status(operator, "POST", "/hello/fan"), 200);
    const hidden = modAs(user({ defaultLevel: "control", grants: { hello: "deny" } }));
    assert.equal(await status(hidden, "GET", "/hello/x"), 403);
    assert.equal(await status(hidden, "GET", "/core"), 200);
  });

  test("an admin may call anything", async () => {
    const admin = modAs(user({ admin: true }));
    for (const [method, path] of [["GET", "/core"], ["POST", "/hello/fan"], ["GET", "/settings"]]) {
      assert.equal(await status(admin, method, path), 200, path);
    }
  });

  test("a route without a valid access is refused at startup", () => {
    assert.throws(() => new HttpMod([{ method: "GET", path: "/x", handler: ok } as unknown as HttpRoute]), /access must be/);
    assert.throws(() => new HttpMod([{ method: "GET", path: "/x", access: "write", handler: ok } as unknown as HttpRoute]), /access must be/);
  });
});

describe("HttpMod origin", () => {
  const mod = modAs(undefined);

  test("a POST from Astra's own page, or with no Origin, goes through", async () => {
    assert.equal(await status(mod, "POST", "/open", { origin: "http://astra.test", host: "astra.test" }), 200);
    assert.equal(await status(mod, "POST", "/open"), 200);
  });

  test("a POST from another site's page is 403", async () => {
    assert.equal(await status(mod, "POST", "/open", { origin: "http://evil.test", host: "astra.test" }), 403);
    assert.equal(await status(mod, "POST", "/open", { origin: "null", host: "astra.test" }), 403);
  });

  test("a DELETE from another site's page is 403 too", async () => {
    assert.equal(await status(mod, "DELETE", "/open", { origin: "http://evil.test", host: "astra.test" }), 403);
    assert.equal(await status(mod, "DELETE", "/open", { origin: "http://astra.test", host: "astra.test" }), 200);
  });

  test("a GET is not checked", async () => {
    assert.equal(await status(mod, "GET", "/open", { origin: "http://evil.test", host: "astra.test" }), 200);
  });
});

describe("HttpMod pages", () => {
  const pages: HttpRoute[] = [
    { method: "GET", path: "/app/hello", access: "read", app: "hello", page: true, handler: ok },
    { method: "GET", path: "/data/x",    access: "read", app: "hello",             handler: ok },
  ];
  const refusedPage = (_req: Request, status: 401 | 403) => new Response(`page ${status}`, { status: status === 401 ? 302 : 403 });

  /** Return the status and body `u` gets for `path`. */
  async function get(u: User | undefined, path: string) {
    const mod = new HttpMod(pages, { currentUser: async () => u, refusedPage });
    const res = await mod.service(new Request(`http://astra.test${path}`));
    return `${res.status} ${await res.text()}`;
  }

  test("a page refused goes to refusedPage: signed out as 401, no access as 403", async () => {
    assert.equal(await get(undefined, "/app/hello"), "302 page 401");
    assert.equal(await get(user({ grants: { hello: "deny" } }), "/app/hello"), "403 page 403");
    assert.equal(await get(user(), "/app/hello"), "200 ok");
  });

  test("a route that is not a page still answers a bare 401 or 403", async () => {
    assert.equal(await get(undefined, "/data/x"), "401 Unauthorized");
    assert.equal(await get(user({ grants: { hello: "deny" } }), "/data/x"), "403 Forbidden");
  });
});
