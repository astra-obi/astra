// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Finding } from "@astra-obi/shared/model";
import {
  addMonths, byRule, firstSentence, formatCost, formatMinutes, monthsBetween, rangeMonths, ruleHistory,
  spanLabel, thisMonth, totals,
} from "../src/client/findings.ts";

/** Return a finding of rule `rule` in `month`, with `more`. */
function finding(rule: string, month: string, more: Partial<Finding> = {}): Finding {
  return {
    id: `f.${rule}.${month}`, inspector: "skyspark", rule, month, title: rule,
    zoneIds: [], spaceIds: [], assetIds: [], sourceIds: [], ...more,
  };
}

describe("months", () => {
  test("months go forward and back across years", () => {
    assert.equal(addMonths("2026-12", 1), "2027-01");
    assert.equal(addMonths("2026-01", -1), "2025-12");
    assert.equal(addMonths("2026-11", -11), "2025-12");
    assert.deepEqual(monthsBetween("2025-11", "2026-02"), ["2025-11", "2025-12", "2026-01", "2026-02"]);
  });

  test("this month is the project's, in its own time zone", () => {
    const now = new Date("2027-01-01T03:00:00Z");
    assert.equal(thisMonth("New_York", now), "2026-12");
    assert.equal(thisMonth("UTC", now), "2027-01");
  });

  test("a range's months include this one, but for last month", () => {
    assert.deepEqual(rangeMonths("month", "2026-12"), { start: "2026-12", end: "2026-12" });
    assert.deepEqual(rangeMonths("last", "2026-01"), { start: "2025-12", end: "2025-12" });
    assert.deepEqual(rangeMonths("3m", "2026-12"), { start: "2026-10", end: "2026-12" });
    assert.deepEqual(rangeMonths("12m", "2026-12"), { start: "2026-01", end: "2026-12" });
  });

  test("a span names its year once if it is all in one", () => {
    assert.equal(spanLabel("2026-11", "2026-11"), "Nov 2026");
    assert.equal(spanLabel("2026-09", "2026-11"), "Sep – Nov 2026");
    assert.equal(spanLabel("2025-11", "2026-01"), "Nov 2025 – Jan 2026");
  });
});

describe("byRule", () => {
  test("a rule's months become one row, with what they cost summed", () => {
    const [r] = byRule([
      finding("heat_cool", "2026-11", { minutes: 60, avoidableCost: 100 }),
      finding("heat_cool", "2026-10", { minutes: 30 }),
    ]);
    assert.equal(r.latest.month, "2026-11");
    assert.deepEqual(r.findings.map((f) => f.month), ["2026-10", "2026-11"]);
    assert.equal(r.minutes, 90);
    assert.equal(r.avoidableCost, 100);
  });

  test("the costliest come first, then the longest active", () => {
    const rules = byRule([
      finding("a", "2026-11", { avoidableCost: 10, minutes: 500 }),
      finding("b", "2026-11", { avoidableCost: 300 }),
      finding("c", "2026-11", { avoidableCost: 10, minutes: 900 }),
    ]);
    assert.deepEqual(rules.map((r) => r.latest.rule), ["b", "c", "a"]);
  });

  test("a sum is undefined only if no finding reports it", () => {
    const [r] = byRule([finding("a", "2026-11")]);
    assert.equal(r.minutes, undefined);
    assert.equal(r.avoidableCost, undefined);
  });

  test("totals count rules, not months; history is one rule's, oldest first", () => {
    const all = [finding("a", "2026-11", { avoidableCost: 5 }), finding("a", "2026-10", { avoidableCost: 7 }), finding("b", "2026-11")];
    assert.deepEqual(totals(all), { cost: 12, minutes: 0, rules: 2 });
    assert.deepEqual(ruleHistory(all, all[0]).map((f) => f.month), ["2026-10", "2026-11"]);
  });
});

describe("formatting", () => {
  test("costs show cents only under ten", () => {
    assert.equal(formatCost(1240.5, "USD"), "$1,241");
    assert.equal(formatCost(4.5, "USD"), "$4.50");
    assert.equal(formatCost(0, "USD"), "$0");
  });

  test("time active in minutes, hours and minutes, or hours", () => {
    assert.equal(formatMinutes(45), "45 min");
    assert.equal(formatMinutes(860), "14 h 20 min");
    assert.equal(formatMinutes(120), "2 h");
    assert.equal(formatMinutes(78720), "1,312 h");
  });

  test("a preview is the first sentence, as plain text", () => {
    assert.equal(firstSentence("AHU-1 heated **and** cooled. It did so daily.\n\nMore."), "AHU-1 heated and cooled.");
    assert.equal(firstSentence("- See [the guide](https://x.test) first"), "See the guide first");
    assert.equal(firstSentence(""), "");
  });
});
