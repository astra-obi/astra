// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { Auth, SESSION_COOKIE } from "../src/auth.ts";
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

/** Return a POST to `path`, with `body` as JSON, and `cookie` if given. */
function post(path: string, body?: unknown, cookie?: string): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cookie !== undefined) {
    headers.cookie = cookie;
  }
  return new Request(`http://astra.test${path}`, {
    method: "POST",
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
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
  return new Request("http://astra.test/", { headers: { cookie: `other=1; ${SESSION_COOKIE}=${token}` } });
}

describe("Auth", () => {
  test("sign-in starts a session, and sets its cookie", async () => {
    const res = await mod.service(post("/auth/sign-in", { username: "alice", password: PW }));
    assert.equal(res.status, 204);
    const { token, header } = setCookie(res);
    assert.match(header, /; HttpOnly; SameSite=Lax; Path=\/; Max-Age=34560000$/);
    assert.equal((await auth.currentUser(withCookie(token)))?.username, "Alice");
  });

  test("a wrong password or unknown username is refused, after the delay", async () => {
    for (const body of [
      { username: "alice", password: "wrong horse battery" },
      { username: "nobody", password: PW },
    ]) {
      const start = Date.now();
      const res = await mod.service(post("/auth/sign-in", body));
      assert.equal(res.status, 401);
      assert.deepEqual(await res.json(), { error: "Wrong username or password." });
      assert.equal(res.headers.get("set-cookie"), null);
      assert.ok(Date.now() - start >= DELAY_MS - 5, "answered before the delay");
    }
  });

  test("a body without a username and password is a 400", async () => {
    for (const body of [undefined, "not json", { username: "alice" }, { username: 1, password: PW }]) {
      const res = await mod.service(post("/auth/sign-in", body));
      assert.equal(res.status, 400);
    }
  });

  test("signing in again replaces the session", async () => {
    const first = setCookie(await mod.service(post("/auth/sign-in", { username: "alice", password: PW }))).token;
    const cookie = `${SESSION_COOKIE}=${first}`;
    const second = setCookie(await mod.service(post("/auth/sign-in", { username: "alice", password: PW }, cookie))).token;
    assert.equal(await auth.currentUser(withCookie(first)), undefined);
    assert.equal((await auth.currentUser(withCookie(second)))?.username, "Alice");
  });

  test("sign-out ends the session, and clears its cookie", async () => {
    const { token } = setCookie(await mod.service(post("/auth/sign-in", { username: "alice", password: PW })));
    const res = await mod.service(post("/auth/sign-out", undefined, `${SESSION_COOKIE}=${token}`));
    assert.equal(res.status, 204);
    const cleared = setCookie(res);
    assert.equal(cleared.token, "");
    assert.match(cleared.header, /Max-Age=0$/);
    assert.equal(await auth.currentUser(withCookie(token)), undefined);
  });

  test("sign-out works when signed out", async () => {
    const res = await mod.service(post("/auth/sign-out"));
    assert.equal(res.status, 204);
  });

  test("currentUser is undefined without a cookie, or with a bad one", async () => {
    assert.equal(await auth.currentUser(new Request("http://astra.test/")), undefined);
    assert.equal(await auth.currentUser(withCookie("nope")), undefined);
    assert.equal(await auth.currentUser(withCookie("")), undefined);
  });
});
