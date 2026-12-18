// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ianaTz } from "../src/tz.ts";

describe("ianaTz", () => {
  test("maps Novant short names to full IANA names", () => {
    assert.equal(ianaTz("New_York"), "America/New_York");
    assert.equal(ianaTz("Los_Angeles"), "America/Los_Angeles");
    assert.equal(ianaTz("London"), "Europe/London");
  });

  test("returns full names unchanged", () => {
    assert.equal(ianaTz("America/Chicago"), "America/Chicago");
    assert.equal(ianaTz("UTC"), "UTC");
  });

  test("throws for unknown time zones", () => {
    assert.throws(() => ianaTz("Nowhere"), RangeError);
    assert.throws(() => ianaTz(""), RangeError);
  });
});
