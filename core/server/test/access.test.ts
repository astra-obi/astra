// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { allows, can } from "../src/access.ts";
import { user } from "./test-user.ts";

describe("can", () => {
  test("an admin can do anything, anywhere", () => {
    assert.equal(can(user({ admin: true }), "hello", "control"), true);
    assert.equal(can(user({ admin: true }), undefined, "control"), true);
  });

  test("a grant raises the level on its app, with the ones below it", () => {
    const u = user({ grants: { hello: "edit" } });
    assert.equal(can(u, "hello", "read"), true);
    assert.equal(can(u, "hello", "edit"), true);
    assert.equal(can(u, "hello", "control"), false);
    assert.equal(can(u, "acme", "edit"), false);
  });

  test("the default level covers core data and apps without a grant", () => {
    const u = user({ defaultLevel: "read", grants: { hello: "control" } });
    assert.equal(can(u, undefined, "read"), true);
    assert.equal(can(u, undefined, "edit"), false);
    assert.equal(can(u, "acme", "read"), true);
    assert.equal(can(u, "hello", "control"), true);
  });

  test("a grant below the default level lowers it, on its app", () => {
    const u = user({ defaultLevel: "edit", grants: { hello: "read" } });
    assert.equal(can(u, "hello", "edit"), false);
    assert.equal(can(u, "hello", "read"), true);
  });

  test("a grant of deny refuses its app, and only it", () => {
    const u = user({ defaultLevel: "control", grants: { hello: "deny" } });
    assert.equal(can(u, "hello", "read"), false);
    assert.equal(can(u, "acme", "control"), true);
    assert.equal(can(u, undefined, "control"), true);
  });

  test("an admin's deny is ignored: admins see every app", () => {
    assert.equal(can(user({ admin: true, grants: { hello: "deny" } }), "hello", "control"), true);
  });
});

describe("allows", () => {
  test("public lets anyone in; anything else needs a user", () => {
    assert.equal(allows(undefined, undefined, "public"), true);
    assert.equal(allows(undefined, undefined, "read"), false);
  });

  test("user needs anyone signed in, whatever their levels", () => {
    assert.equal(allows(undefined, undefined, "user"), false);
    assert.equal(allows(user(), undefined, "user"), true);
  });

  test("admin needs an admin", () => {
    assert.equal(allows(user({ defaultLevel: "control" }), undefined, "admin"), false);
    assert.equal(allows(user({ admin: true }), undefined, "admin"), true);
  });
});
