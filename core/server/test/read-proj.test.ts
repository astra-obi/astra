// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Dx } from "../src/dx.ts";
import { readProj } from "../src/read-proj.ts";

test("readProj makes a Proj from the dx's reads", async () => {
  const dx = {
    projMeta: async () => ({ id: 7, name: "Test", version: "1", city: "Richmond", tz: "New_York", currency: "USD", localeTempUnit: "F" }),
    zones: async () => [{ id: "z.1", name: "HVAC", type: "hvac", feedsSpaceIds: [], fedByAssetIds: [] }],
    spaces: async () => [],
    systems: async () => [{ id: "sys.1", name: "Hot Water", type: "water",
      assetIds: [], fedBySystemIds: [], feedsSystemIds: [],
      feedsSpaceIds: [], props: {} }],
    assets: async () => [],
    sources: async () => [{ id: "s.1", name: "VAV-1", type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: "sm.1" }],
    sourceMaps: async () => [{ id: "sm.1", name: "VAV", points: [
      { id: 2, name: "ZN-T", type: "temp", addr: "AI1", kind: "num", unit: "°F", writable: false, props: {} },
    ] }],
  } as unknown as Dx;
  const proj = await readProj(dx);
  assert.equal(proj.meta.name, "Test");
  assert.equal(proj.zone("z.1")?.name, "HVAC");
  assert.equal(proj.system("sys.1")?.name, "Hot Water");
  assert.deepEqual(proj.points("s.1").map((p) => p.id), ["s.1.2"]);
});
