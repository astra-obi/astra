// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { loadSecrets } from "../src/secrets.ts";

describe("loadSecrets", () => {
  test("names: .env's in file order, then env vars', minus empty ones", async () => {
    const dir = await mkdtemp(join(tmpdir(), "astra-secrets-"));
    try {
      await writeFile(join(dir, ".env"), "B=2\nA=1\nEMPTY=\n");
      const secrets = await loadSecrets(dir, { C: "3", A: "env", BLANK: "" });
      assert.deepEqual(secrets.names(), ["B", "A", "C"]);
      assert.equal(secrets.get("A"), "env");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
