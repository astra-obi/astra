// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { USER_SESSION_IDLE_MS } from "../src/store/user-session-store.ts";
import { Store } from "../src/store/store.ts";

const PW = "correct horse battery";
const DAY = 24 * 60 * 60 * 1000;

let home: string;
let store: Store;

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "astra-test-"));
  store = Store.open({ homeDir: home, extDir: join(home, "exts"), varDir: join(home, "var") });
  await store.users.add({ username: "Alice", name: "Alice", password: PW, admin: true });
  await store.users.add({ username: "bob", name: "Bob", password: PW });
});

afterEach(() => {
  mock.timers.reset();
  store.close();
  rmSync(home, { recursive: true, force: true });
});

describe("UserSessionStore", () => {
  test("a token signs its user in, until it is ended", async () => {
    const { userSessions } = store;
    const token = await userSessions.start("alice");
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(await userSessions.check(token), "Alice");
    assert.equal(await userSessions.check(`${token}x`), undefined);
    await userSessions.end(token);
    assert.equal(await userSessions.check(token), undefined);
  });

  test("each session has its own token", async () => {
    const { userSessions } = store;
    const a = await userSessions.start("alice");
    const b = await userSessions.start("alice");
    assert.notEqual(a, b);
    await userSessions.end(a);
    assert.equal(await userSessions.check(b), "Alice");
  });

  test("a session ends after 14 days unused, and use keeps it going", async () => {
    mock.timers.enable({ apis: ["Date"], now: 0 });
    const { userSessions } = store;
    const used = await userSessions.start("alice");
    const idle = await userSessions.start("bob");
    mock.timers.setTime(10 * DAY);
    assert.equal(await userSessions.check(used), "Alice");
    mock.timers.setTime(USER_SESSION_IDLE_MS);
    assert.equal(await userSessions.check(idle), undefined);
    mock.timers.setTime(20 * DAY);
    assert.equal(await userSessions.check(used), "Alice");
  });

  test("prune deletes the expired sessions only", async () => {
    mock.timers.enable({ apis: ["Date"], now: 0 });
    const { userSessions } = store;
    await userSessions.start("bob");
    mock.timers.setTime(5 * DAY);
    const fresh = await userSessions.start("alice");
    mock.timers.setTime(USER_SESSION_IDLE_MS + DAY);
    assert.equal(await userSessions.prune(), 1);
    assert.equal(await userSessions.check(fresh), "Alice");
  });

  test("endAll, a new password, and deleting the user end their sessions", async () => {
    const { userSessions, users } = store;
    const a = await userSessions.start("alice");
    const b1 = await userSessions.start("bob");
    await userSessions.endAll("BOB");
    assert.equal(await userSessions.check(b1), undefined);
    const b2 = await userSessions.start("bob");
    await users.setPassword("bob", "a new password 2");
    assert.equal(await userSessions.check(b2), undefined);
    const b3 = await userSessions.start("bob");
    await users.delete("bob");
    assert.equal(await userSessions.check(b3), undefined);
    assert.equal(await userSessions.check(a), "Alice");
  });

  test("start refuses an unknown user", async () => {
    await assert.rejects(store.userSessions.start("nobody"), /no user nobody/);
  });
});
