// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import type { Env } from "../src/env.ts";
import { migrations } from "../src/store/migrations.ts";
import { hashPassword, verifyPassword } from "../src/store/password.ts";
import { Store } from "../src/store/store.ts";
import { UserError } from "../src/store/user-store.ts";

const PW = "correct horse battery";

let home: string;
let store: Store;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "astra-test-"));
  const env: Env = { homeDir: home, extDir: join(home, "exts"), varDir: join(home, "var") };
  store = Store.open(env);
});

afterEach(() => {
  store.close();
  rmSync(home, { recursive: true, force: true });
});

/** Assert `p` rejects with a UserError of `code`. */
async function refuses(p: Promise<unknown>, code: UserError["code"]): Promise<void> {
  await assert.rejects(p, (err) => err instanceof UserError && err.code === code);
}

describe("Store", () => {
  test("creates var/ readable only by this account, at the latest version", () => {
    assert.equal(statSync(join(home, "var")).mode & 0o777, 0o700);
    assert.equal(store.version, migrations.length);
  });
});

describe("password", () => {
  test("verifies the right password only", async () => {
    const hash = await hashPassword(PW);
    assert.match(hash, /^scrypt\$17\$8\$1\$/);
    assert.equal(await verifyPassword(PW, hash), true);
    assert.equal(await verifyPassword("wrong horse battery", hash), false);
  });

  test("salts each hash", async () => {
    assert.notEqual(await hashPassword(PW), await hashPassword(PW));
  });
});

describe("UserStore", () => {
  test("the first user must be an admin", async () => {
    const { users } = store;
    await refuses(users.add({ username: "bob", name: "bob", password: PW }), "first-must-be-admin");
    const alice = await users.add({ username: "Alice", name: "Alice", password: PW, admin: true });
    assert.equal(alice.admin, true);
    assert.equal(alice.defaultLevel, "read");
    assert.deepEqual(alice.grants, {});
    const bob = await users.add({ username: "bob", password: PW, name: " Bob Smith " });
    assert.equal(bob.admin, false);
    assert.equal(bob.name, "Bob Smith");
    assert.equal(await users.count(), 2);
  });

  test("usernames keep their case, but compare without it", async () => {
    const { users } = store;
    await users.add({ username: "Alice", name: "Alice", password: PW, admin: true });
    assert.equal((await users.get("ALICE"))?.username, "Alice");
    await refuses(users.add({ username: "alice", name: "alice", password: PW }), "username-taken");
  });

  test("usernames follow the rule", async () => {
    const { users } = store;
    await users.add({ username: "admin", name: "admin", password: PW, admin: true });
    for (const ok of ["front-desk", "a.b_c+d", "alice@acme.com", "x".repeat(64)]) {
      await users.add({ username: ok, name: ok, password: PW });
    }
    for (const bad of ["", "a b", "@alice", "alice@", "a@b@c", "élise", "x".repeat(65)]) {
      await refuses(users.add({ username: bad, name: bad, password: PW }), "invalid-username");
    }
  });

  test("passwords follow the rule", async () => {
    const { users } = store;
    for (const weak of ["short1a", "abcdefgh", "12345678", "ABCDEFG1"]) {
      await refuses(users.add({ username: "admin", name: "admin", password: weak, admin: true }), "weak-password");
    }
    await users.add({ username: "a1", name: "a1", password: "abcdefg1", admin: true });
    await users.add({ username: "a2", name: "a2", password: "ABCDEFGHIJKLMNO", admin: true });
  });

  test("authenticate takes only the right password", async () => {
    const { users } = store;
    await users.add({ username: "Alice", name: "Alice", password: PW, admin: true });
    assert.equal((await users.authenticate("alice", PW))?.username, "Alice");
    assert.equal(await users.authenticate("alice", "wrong horse battery"), undefined);
    assert.equal(await users.authenticate("nobody", PW), undefined);
  });

  test("setPassword changes it", async () => {
    const { users } = store;
    await users.add({ username: "alice", name: "alice", password: PW, admin: true });
    await users.setPassword("alice", "a new password 2");
    assert.equal(await users.authenticate("alice", PW), undefined);
    assert.ok(await users.authenticate("alice", "a new password 2"));
    await refuses(users.setPassword("alice", "short"), "weak-password");
    await refuses(users.setPassword("nobody", PW), "not-found");
  });

  test("update sets the name, default level, and grants", async () => {
    const { users } = store;
    await users.add({ username: "admin", name: "admin", password: PW, admin: true });
    await users.add({ username: "bob", name: "bob", password: PW });
    let bob = await users.update("bob", { name: "Bob", defaultLevel: "read", grants: { hello: "edit" } });
    assert.equal(bob.name, "Bob");
    assert.equal(bob.defaultLevel, "read");
    assert.deepEqual(bob.grants, { hello: "edit" });
    bob = await users.update("bob", { defaultLevel: "edit", grants: { acme: "control", hello: "deny" } });
    assert.equal(bob.defaultLevel, "edit");
    assert.deepEqual(bob.grants, { acme: "control", hello: "deny" });
    await refuses(users.update("bob", { grants: { hello: "admin" as never } }), "invalid-grant");
    await refuses(users.update("bob", { defaultLevel: "deny" as never }), "invalid-grant");
    await refuses(users.update("bob", { defaultLevel: null as never }), "invalid-grant");
    await refuses(users.update("nobody", { name: "x" }), "not-found");
  });

  test("the last admin cannot be deleted or lose admin", async () => {
    const { users } = store;
    await users.add({ username: "alice", name: "alice", password: PW, admin: true });
    await users.add({ username: "bob", name: "bob", password: PW });
    assert.equal(await users.countAdmins(), 1);
    await refuses(users.delete("alice"), "last-admin");
    await refuses(users.update("alice", { admin: false }), "last-admin");
    await users.update("bob", { admin: true });
    assert.equal(await users.countAdmins(), 2);
    await users.update("alice", { admin: false });
    await refuses(users.delete("bob"), "last-admin");
    await users.delete("alice");
    assert.deepEqual((await users.list()).map((u) => u.username), ["bob"]);
  });

  test("delete takes the user's grants with it", async () => {
    const { users } = store;
    await users.add({ username: "admin", name: "admin", password: PW, admin: true });
    await users.add({ username: "bob", name: "bob", password: PW });
    await users.update("bob", { grants: { hello: "edit" } });
    await users.delete("bob");
    const bob = await users.add({ username: "bob", name: "bob", password: PW });
    assert.deepEqual(bob.grants, {});
  });

  test("list returns everyone by username, with grants", async () => {
    const { users } = store;
    await users.add({ username: "carol", name: "carol", password: PW, admin: true });
    await users.add({ username: "Alice", name: "Alice", password: PW });
    await users.add({ username: "bob", name: "bob", password: PW });
    await users.update("bob", { grants: { hello: "read" } });
    const list = await users.list();
    assert.deepEqual(list.map((u) => u.username), ["Alice", "bob", "carol"]);
    assert.deepEqual(list[1].grants, { hello: "read" });
  });
});

describe("UserStore email", () => {
  test("is optional, trimmed, and cleared by null or empty", async () => {
    const { users } = store;
    const alice = await users.add({ username: "alice", name: "alice", password: PW, admin: true });
    assert.equal(alice.email, undefined);
    let bob = await users.add({ username: "bob", name: "bob", password: PW, email: " Bob@Acme.com " });
    assert.equal(bob.email, "Bob@Acme.com");
    bob = await users.update("bob", { email: "" });
    assert.equal(bob.email, undefined);
    bob = await users.update("bob", { email: "bob@acme.com" });
    bob = await users.update("bob", { email: null });
    assert.equal(bob.email, undefined);
  });

  test("must look like an address", async () => {
    const { users } = store;
    await users.add({ username: "alice", name: "alice", password: PW, admin: true });
    for (const bad of ["bob", "bob@", "@acme.com", "bob @acme.com", "a@b@c", `${"x".repeat(250)}@a.co`]) {
      await refuses(users.update("alice", { email: bad }), "invalid-email");
    }
  });

  test("is unique when set, in any case", async () => {
    const { users } = store;
    await users.add({ username: "alice", name: "alice", password: PW, admin: true, email: "alice@acme.com" });
    await refuses(users.add({ username: "bob", name: "bob", password: PW, email: "ALICE@acme.com" }), "email-taken");
    await users.add({ username: "bob", name: "bob", password: PW });
    await users.add({ username: "carol", name: "carol", password: PW });
    await refuses(users.update("bob", { email: "Alice@Acme.com" }), "email-taken");
    await users.update("alice", { email: "ALICE@acme.com" });
    assert.equal((await users.get("alice"))?.email, "ALICE@acme.com");
  });
});

describe("UserStore name", () => {
  test("is required, trimmed, and at most 100 characters", async () => {
    const { users } = store;
    for (const bad of ["", "   ", "x".repeat(101)]) {
      await refuses(users.add({ username: "alice", name: bad, password: PW, admin: true }), "invalid-name");
    }
    const alice = await users.add({ username: "alice", name: " Alice Smith ", password: PW, admin: true });
    assert.equal(alice.name, "Alice Smith");
    await refuses(users.update("alice", { name: " " }), "invalid-name");
    assert.equal((await users.update("alice", { name: "Alice" })).name, "Alice");
  });
});
