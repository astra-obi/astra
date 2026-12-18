// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { addDays, dayOf, localToUtc, startOfDay, tzOffset } from "../src/time.ts";

const NY = "America/New_York";

describe("time", () => {
  test("dayOf uses the given time zone, not UTC", () => {
    // 2026-12-18T03:00Z is still the 17th in New York
    assert.equal(dayOf(Date.parse("2026-12-18T03:00:00Z"), NY), "2026-12-17");
    assert.equal(dayOf(Date.parse("2026-12-18T03:00:00Z"), "UTC"), "2026-12-18");
  });

  test("addDays crosses months and years", () => {
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  });

  test("tzOffset follows daylight saving", () => {
    assert.equal(tzOffset(Date.parse("2026-12-17T12:00:00Z"), NY), -5 * 3_600_000);
    assert.equal(tzOffset(Date.parse("2026-07-17T12:00:00Z"), NY), -4 * 3_600_000);
  });

  test("startOfDay is local midnight", () => {
    assert.equal(startOfDay("2026-12-17", NY), Date.parse("2026-12-17T00:00:00-05:00"));
    assert.equal(startOfDay("2026-07-17", NY), Date.parse("2026-07-17T00:00:00-04:00"));
  });

  test("localToUtc on the days clocks change", () => {
    // 2026-03-08: 2am jumps to 3am; 2026-11-01: 2am falls back to 1am
    assert.equal(localToUtc(Date.UTC(2026, 2, 8, 1), NY), Date.parse("2026-03-08T01:00:00-05:00"));
    assert.equal(localToUtc(Date.UTC(2026, 2, 8, 3), NY), Date.parse("2026-03-08T03:00:00-04:00"));
    assert.equal(localToUtc(Date.UTC(2026, 10, 1, 12), NY), Date.parse("2026-11-01T12:00:00-05:00"));
  });
});
