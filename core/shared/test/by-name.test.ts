// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { byName, compareNames } from "../src/by-name.ts";

describe("byName", () => {
  test("sorts anything with a name as people read it, so VAV-2 is before VAV-10", () => {
    const list = ["VAV-10", "AHU-1", "VAV-2"].map((name) => ({ name }));
    assert.deepEqual(list.sort(byName).map((x) => x.name), ["AHU-1", "VAV-2", "VAV-10"]);
    assert.ok(compareNames("VAV-2", "VAV-10") < 0);
  });
});
