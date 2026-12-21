// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Point } from "@astra-obi/shared/model";
import { areaPath, bandPath, formatVal, linePath, nearestIndex, presetRange, timeTicks, valScale } from "../src/chart-scale.ts";

const NY = "America/New_York";
const HOUR = 3_600_000;

/** Midnight starting 2026-12-17 in New York. */
const DEC17 = Date.parse("2026-12-17T00:00:00-05:00");

describe("presetRange", () => {
  const now = DEC17 + 15 * HOUR;

  test("today and yesterday are whole local days", () => {
    assert.deepEqual(presetRange("today", NY, now), { start: DEC17, end: DEC17 + 24 * HOUR });
    assert.deepEqual(presetRange("yesterday", NY, now), { start: DEC17 - 24 * HOUR, end: DEC17 });
  });

  test("week, month, and year are the last 7, 30, and 365 days, ending with today", () => {
    assert.deepEqual(presetRange("week", NY, now), { start: DEC17 - 6 * 24 * HOUR, end: DEC17 + 24 * HOUR });
    assert.equal(presetRange("month", NY, now).start, DEC17 - 29 * 24 * HOUR);
    assert.equal(presetRange("year", NY, now).start, Date.parse("2025-12-18T00:00:00-05:00"));
  });

  test("a day when clocks change is 23 hours", () => {
    const r = presetRange("today", NY, Date.parse("2026-03-08T12:00:00-04:00"));
    assert.equal(r.end - r.start, 23 * HOUR);
  });
});

describe("valScale", () => {
  test("rounds out to nice ticks", () => {
    assert.deepEqual(valScale(68.2, 74.9, 5), { min: 68, max: 76, ticks: [68, 70, 72, 74, 76] });
  });

  test("small steps don't pick up float noise", () => {
    assert.deepEqual(valScale(0.1, 0.3, 2).ticks, [0.1, 0.2, 0.3]);
  });

  test("pads a flat line so it sits in the middle", () => {
    const s = valScale(50, 50, 4);
    assert.ok(s.min < 50 && s.max > 50);
    assert.ok(valScale(0, 0).max > 0);
  });
});

describe("timeTicks", () => {
  const day = { start: DEC17, end: DEC17 + 24 * HOUR };

  test("a day gets round hours, with midnight marked as a date", () => {
    const ticks = timeTicks(day, NY, 8);
    assert.deepEqual(ticks.map((t) => (t.t - DEC17) / HOUR), [0, 3, 6, 9, 12, 15, 18, 21]);
    assert.deepEqual(ticks.map((t) => t.unit), ["day", "time", "time", "time", "time", "time", "time", "time"]);
  });

  test("a week gets local midnights", () => {
    const ticks = timeTicks({ start: DEC17, end: DEC17 + 7 * 24 * HOUR }, NY, 8);
    assert.equal(ticks.length, 7);
    assert.ok(ticks.every((t) => t.unit === "day" && (t.t - DEC17) % (24 * HOUR) === 0));
  });

  test("hours stay on the clock across a time change", () => {
    const start = Date.parse("2026-03-08T00:00:00-05:00");
    const ticks = timeTicks({ start, end: Date.parse("2026-03-09T00:00:00-04:00") }, NY, 8);
    const hours = ticks.map((t) => new Date(t.t).toLocaleString("en-US", { timeZone: NY, hour: "numeric", hourCycle: "h23" }));
    assert.deepEqual(hours, ["00", "03", "06", "09", "12", "15", "18", "21"]);
  });

  test("a year gets the 1st of each month, at local midnight", () => {
    const year = presetRange("year", NY, DEC17);
    const ticks = timeTicks(year, NY, 12);
    const days = ticks.map((t) => new Date(t.t).toLocaleDateString("en-CA", { timeZone: NY }));
    assert.equal(ticks.length, 12);
    assert.equal(days[0], "2026-01-01");
    assert.equal(days[11], "2026-12-01");
    assert.ok(ticks.every((t) => t.unit === "month" && new Date(t.t).toLocaleTimeString("en-US", { timeZone: NY, hourCycle: "h23" }) === "00:00:00"));
  });

  test("a narrow year gets every few months, on round ones", () => {
    const ticks = timeTicks(presetRange("year", NY, DEC17), NY, 5);
    const months = ticks.map((t) => new Date(t.t).toLocaleDateString("en-US", { timeZone: NY, month: "short" }));
    assert.deepEqual(months, ["Jan", "Apr", "Jul", "Oct"]);
  });

  test("never more than asked for", () => {
    assert.ok(timeTicks(day, NY, 3).length <= 3);
  });
});

describe("paths", () => {
  test("a line breaks at gaps", () => {
    assert.equal(linePath([0, 10, 20, 30], [5, 6, null, 8], false), "M0,5L10,6M30,8");
  });

  test("a step line holds each value until the next", () => {
    assert.equal(linePath([0, 10, 20], [5, 6, 7], true), "M0,5H10V6H20V7");
  });

  test("an area closes each run down to the base", () => {
    assert.equal(areaPath([0, 10, 20, 30], [5, 6, null, 8], false, 50), "M0,5L10,6V50H0ZM30,8V50H30Z");
  });

  test("a band steps along one edge, then back along the other", () => {
    assert.equal(bandPath([0, 10, 20], [5, 5, 3], [9, 9, 7]), "M0,5H10V5H20V3V7V9H10V9H0Z");
  });

  test("a band breaks wherever either edge has a gap", () => {
    assert.equal(bandPath([0, 10, 20, 30], [5, 5, null, 4], [9, 9, 9, 8]), "M0,5H10V5V9V9H0ZM30,4V8Z");
  });
});

describe("nearestIndex", () => {
  const ts = [0, 10, 20, 30];

  test("finds the closest time, taking the earlier on a tie", () => {
    assert.equal(nearestIndex(ts, 14), 1);
    assert.equal(nearestIndex(ts, 16), 2);
    assert.equal(nearestIndex(ts, 15), 1);
  });

  test("clamps to the ends, and -1 when empty", () => {
    assert.equal(nearestIndex(ts, -5), 0);
    assert.equal(nearestIndex(ts, 99), 3);
    assert.equal(nearestIndex([], 5), -1);
  });
});

describe("formatVal", () => {
  test("numbers with units", () => {
    assert.equal(formatVal(72.456, "°F"), "72.46°F");
    assert.equal(formatVal(45, "%"), "45 %");
    assert.equal(formatVal(3), "3");
  });

  test("states by name, and missing as a dash", () => {
    const occ = { enumStates: [{ val: 0, name: "Unocc" }, { val: 1, name: "Occ" }] } as Point;
    assert.equal(formatVal(1, undefined, occ), "Occ");
    assert.equal(formatVal(null, "°F"), "—");
  });
});
