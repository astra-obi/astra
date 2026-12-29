// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { BUILDING } from "../../../core/shared/test/test-proj.ts";
import { pagedSystems } from "../src/client/paged-systems.ts";

/** Return the names of `list`. */
const names = (list: readonly { name: string }[]) => list.map((x) => x.name);

describe("pagedSystems", () => {
  test("is every system an asset is in, but one its AHU's page stands for", () => {
    const paged = (id: string) => names(pagedSystems(BUILDING, BUILDING.asset(id)!)).sort();
    assert.deepEqual(paged("HX-1"), ["Hot Water", "Loop"]);
    assert.deepEqual(paged("OAF-1"), ["Outside Air"]);
    assert.deepEqual([paged("AHU-1"), paged("VAV-2"), paged("M-1")], [[], [], []]);
  });
});
