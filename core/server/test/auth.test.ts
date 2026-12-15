// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { Auth, SESSION_COOKIE, safeNext, signinUrl } from "../src/auth.ts";
import { HttpMod } from "../src/http-mod.ts";
import { Store } from "../src/store/store.ts";

const PW = "correct horse battery";
const DELAY_MS = 200;

let home: string;
let store: Store;
let auth: Auth;
let mod: HttpMod;

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "astra-test-"));
  store = Store.open({ homeDir: home, extDir: join(home, "exts"), varDir: join(home, "var") });
  await store.users.add({ username: "Alice", name: "Alice", password: PW, admin: true });
  auth = new Auth(store, { delayMs: DELAY_MS });
  mod = new HttpMod(auth.routes());
});

afterEach(() => {
  store.close();
  rmSync(home, { recursive: true, force: true });
});

/** Return a POST of the sign-in form's `fields` to `path`, with `cookie` if given. */
function post(path: string, fields?: Record<string, string>, cookie?: string): Request {
  const headers: Record<string, string> = {};
  if (cookie !== undefined) {
    headers.cookie = cookie;
  }
  return new Request(`http://astra.test${path}`, {
    method: "POST",
    headers,
    body: fields === undefined ? undefined : new URLSearchParams(fields),
  });
}

/** Return a GET of `path`, with `cookie` if given. */
function get(path: string, cookie?: string): Request {
  return new Request(`http://astra.test${path}`, { headers: cookie === undefined ? {} : { cookie } });
}

/** Return the session token a response's Set-Cookie sets, and the whole header. */
function setCookie(res: Response): { token: string; header: string } {
  const header = res.headers.get("set-cookie") ?? "";
  const m = new RegExp(`^${SESSION_COOKIE}=([^;]*)`).exec(header);
  assert.ok(m, `no ${SESSION_COOKIE} cookie in: ${header}`);
  return { token: m[1], header };
}

/** Return a GET carrying the session cookie `token`. */
function withCookie(token: string): Request {
  return get("/", `other=1; ${SESSION_COOKIE}=${token}`);
}

/** Sign in as alice, and return the session token. */
async function signin(next = "/"): Promise<string> {
  const res = await mod.service(post("/auth/signin", { username: "alice", password: PW, next }));
  assert.equal(res.status, 303);
  return setCookie(res).token;
}

describe("sign-in page", () => {
  test("is plain HTML: no app code, only the logo and icon", async () => {
    const res = await mod.service(get("/auth/signin?next=/app/hello"));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const html = await res.text();
    assert.match(html, /<form method="post" action="\/auth\/signin">/);
    assert.match(html, /name="next" value="\/app\/hello"/);
    assert.doesNotMatch(html, /<script[^>]*src=|<link[^>]*stylesheet|importmap|\/static\/(js|css)\//);
  });

  test("drops an unsafe next", async () => {
    const html = await (await mod.service(get("/auth/signin?next=//evil.test"))).text();
    assert.match(html, /name="next" value="\/"/);
  });

  test("signed in, goes on to next", async () => {
    const token = await signin();
    const res = await mod.service(get("/auth/signin?next=/app/hello", `${SESSION_COOKIE}=${token}`));
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), "/app/hello");
  });
});

describe("sign-in", () => {
  test("starts a session, sets its cookie, and goes on to next", async () => {
    const res = await mod.service(post("/auth/signin", { username: "ALICE", password: PW, next: "/app/hello" }));
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), "/app/hello");
    const { token, header } = setCookie(res);
    assert.match(header, /; HttpOnly; SameSite=Lax; Path=\/; Max-Age=34560000$/);
    assert.equal((await auth.currentUser(withCookie(token)))?.username, "Alice");
  });

  test("goes to / for an unsafe or missing next", async () => {
    for (const next of ["//evil.test", "https://evil.test/", undefined]) {
      const fields: Record<string, string> = { username: "alice", password: PW };
      if (next !== undefined) {
        fields.next = next;
      }
      const res = await mod.service(post("/auth/signin", fields));
      assert.equal(res.headers.get("location"), "/", String(next));
    }
  });

  test("a wrong password or unknown username shows the page again, after the delay", async () => {
    for (const username of ["alice", "nobody"]) {
      const start = Date.now();
      const res = await mod.service(post("/auth/signin", { username, password: "wrong horse battery", next: "/app/x" }));
      assert.equal(res.status, 401);
      assert.equal(res.headers.get("set-cookie"), null);
      const html = await res.text();
      assert.match(html, /Wrong username or password\./);
      assert.match(html, new RegExp(`name="username" value="${username}"`));
      assert.match(html, /name="next" value="\/app\/x"/);
      assert.ok(Date.now() - start >= DELAY_MS - 5, "answered before the delay");
    }
  });

  test("what was typed is escaped when shown again", async () => {
    const res = await mod.service(post("/auth/signin", { username: '"><script>x</script>', password: "nope" }));
    const html = await res.text();
    assert.doesNotMatch(html, /<script>x/);
    assert.match(html, /value="&quot;&gt;&lt;script&gt;x&lt;\/script&gt;"/);
  });

  test("a form without a username and password is a 400", async () => {
    const forms: (Record<string, string> | undefined)[] = [undefined, {}, { username: "alice" }, { username: "", password: PW }];
    for (const fields of forms) {
      const res = await mod.service(post("/auth/signin", fields));
      assert.equal(res.status, 400);
      assert.match(await res.text(), /Enter your username and password\./);
    }
  });

  test("signing in again replaces the session", async () => {
    const first = await signin();
    const res = await mod.service(post("/auth/signin", { username: "alice", password: PW }, `${SESSION_COOKIE}=${first}`));
    const second = setCookie(res).token;
    assert.equal(await auth.currentUser(withCookie(first)), undefined);
    assert.equal((await auth.currentUser(withCookie(second)))?.username, "Alice");
  });
});

describe("sign-out", () => {
  test("ends the session, and clears its cookie", async () => {
    const token = await signin();
    const res = await mod.service(post("/auth/signout", undefined, `${SESSION_COOKIE}=${token}`));
    assert.equal(res.status, 204);
    const cleared = setCookie(res);
    assert.equal(cleared.token, "");
    assert.match(cleared.header, /Max-Age=0$/);
    assert.equal(await auth.currentUser(withCookie(token)), undefined);
  });

  test("works when signed out", async () => {
    assert.equal((await mod.service(post("/auth/signout"))).status, 204);
  });

  test("currentUser is undefined without a cookie, or with a bad one", async () => {
    assert.equal(await auth.currentUser(get("/")), undefined);
    assert.equal(await auth.currentUser(withCookie("nope")), undefined);
    assert.equal(await auth.currentUser(withCookie("")), undefined);
  });
});

describe("safeNext", () => {
  test("keeps a path on this site", () => {
    for (const next of ["/", "/app/hello", "/app/hello/about?x=1#y"]) {
      assert.equal(safeNext(next), next);
    }
  });

  test("anything else goes to /: other sites, odd forms, sign-in itself", () => {
    for (const next of [null, undefined, "", "app/hello", "//evil.test", "/\\evil.test", "https://evil.test/", "javascript:alert(1)", "/auth/signin", "/auth/signin?next=/x"]) {
      assert.equal(safeNext(next), "/", String(next));
    }
  });

  test("signinUrl carries a safe next, and drops one that is not", () => {
    assert.equal(signinUrl("/app/hello/about?x=1"), "/auth/signin?next=%2Fapp%2Fhello%2Fabout%3Fx%3D1");
    assert.equal(signinUrl("/"), "/auth/signin");
    assert.equal(signinUrl("//evil.test"), "/auth/signin");
  });
});
