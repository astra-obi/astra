// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { PointVal, ProjMeta, SourceMapPoint } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import { TrendFrame } from "@astra-obi/shared/trend-frame";
import { convertTemp, localeFrame, localeProj, localeVals, tempConv } from "../src/locale-temps.ts";

/** Return a number point `id` in `unit`. */
function point(id: number, unit: string | undefined, more: Partial<SourceMapPoint> = {}): SourceMapPoint {
  return { id, name: `P${id}`, type: "zone_air_temp_sensor", addr: "", kind: "num", unit, writable: false, props: {}, ...more };
}

/**
 * Return a project, as published, whose own unit is `unit`: two
 * sources on one map, of a point in °C, one in °F, a flow, and a
 * difference in °C.
 */
function published(unit: ProjMeta["localeTempUnit"]): Proj {
  const source = (id: string) =>
    ({ id, name: id, type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: "sm.1" });
  return new Proj({
    meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: unit },
    zones: [], spaces: [], assets: [],
    systems: [{ id: "sys.1", name: "Hot Water", type: "water", assetIds: [], fedBySystemIds: [], feedsSystemIds: [],
      feedsSpaceIds: [], props: {} }],
    sources: [source("s.1"), source("s.12")],
    sourceMaps: [{ id: "sm.1", name: "AHU", points: [
      point(1, "°C"), point(2, "°F"), point(3, "L/s"), point(4, "°C", { type: "hot_water_diff_temp_sensor" }),
    ] }],
  });
}

/** Return a frame of each point of "s.1", rolled up by `aggregate`. */
function frame(aggregate: TrendFrame["aggregate"]): TrendFrame {
  const pointIds = ["s.1.1", "s.1.2", "s.1.3", "s.1.4"];
  return new TrendFrame({
    start: 0, end: 3, interval: "1hr", aggregate, ts: [0, 1, 2], pointIds,
    vals: Object.fromEntries(pointIds.map((id) => [id, [10, null, "na"]])),
  });
}

const ok = (id: string, val: PointVal["val"]): PointVal => ({ id, val, status: "ok" });

describe("localeProj", () => {
  test("has every temperature in the project's unit, and other units as published", () => {
    const units = (proj: Proj) => proj.points("s.1").map((p) => p.unit);
    assert.deepEqual(units(localeProj(published("F"))), ["°F", "°F", "L/s", "°F"]);
    assert.deepEqual(units(localeProj(published("C"))), ["°C", "°C", "L/s", "°C"]);
  });

  test("keeps the rest of the project, such as its systems", () => {
    assert.equal(localeProj(published("F")).system("sys.1")?.name, "Hot Water");
  });

  test("leaves the published project as it was", () => {
    const proj = published("F");
    localeProj(proj);
    assert.deepEqual(proj.points("s.1").map((p) => p.unit), ["°C", "°F", "L/s", "°C"]);
  });
});

describe("localeVals", () => {
  test("converts just the points that need it, on every source of a map", () => {
    const vals = [ok("s.1.1", 20), ok("s.12.1", 0), ok("s.1.2", 71.2), ok("s.1.3", 20), ok("s.1.4", 5)];
    assert.deepEqual(localeVals(published("F"), vals).map((v) => v.val), [68, 32, 71.2, 20, 9]);
  });

  test("leaves a value alone if there is none, it is in fault, or its point is not known", () => {
    const vals: PointVal[] = [ok("s.1.1", null), { id: "s.1.1", val: "na", status: "fault", errCode: "down" }, ok("s.9.1", 20)];
    assert.deepEqual(localeVals(published("F"), vals), vals);
  });
});

describe("localeFrame", () => {
  test("converts trends, keeping their gaps", () => {
    const f = localeFrame(published("F"), frame("mean"));
    assert.deepEqual(f.pointIds.map((id) => f.vals(id)),
      [[50, null, "na"], [10, null, "na"], [10, null, "na"], [18, null, "na"]]);
    assert.deepEqual([f.interval, f.aggregate, f.ts], ["1hr", "mean", [0, 1, 2]]);
  });

  test("a trend of how much a temperature changed converts as a difference", () => {
    assert.deepEqual(localeFrame(published("F"), frame("diff")).vals("s.1.1"), [18, null, "na"]);
  });

  test("a sum of temperatures has no value, but one of differences does", () => {
    const f = localeFrame(published("F"), frame("sum"));
    assert.deepEqual(f.vals("s.1.1"), [null, null, "na"]);
    assert.deepEqual(f.vals("s.1.3"), [10, null, "na"]);
    assert.deepEqual(f.vals("s.1.4"), [18, null, "na"]);
  });
});

describe("tempConv", () => {
  test("a temperature in the other unit is converted", () => {
    assert.deepEqual(tempConv(point(1, "°C"), "F"), { unit: "°F", diff: false });
    assert.deepEqual(tempConv(point(1, "°F"), "C"), { unit: "°C", diff: false });
  });

  test("anything else is not", () => {
    assert.equal(tempConv(point(1, "°F"), "F"), undefined);
    assert.equal(tempConv(point(1, "K"), "F"), undefined);
    assert.equal(tempConv(point(1, undefined), "F"), undefined);
    assert.equal(tempConv(point(1, "°C", { kind: "enum" }), "F"), undefined);
  });

  test("a difference is known by its unit, its type, or its modifier", () => {
    assert.deepEqual(tempConv(point(1, "Δ°C"), "F"), { unit: "Δ°F", diff: true });
    for (const type of ["chilled_water_diff_temp_sensor", "air_temp_bias_sensor", "air_temp_offset_setpoint",
      "refrig_superheat_sensor", "refrig_subcooling_sensor"]) {
      assert.deepEqual(tempConv(point(1, "°C", { type }), "F"), { unit: "°F", diff: true }, type);
    }
    for (const modifier of ["offset", "differential"]) {
      assert.equal(tempConv(point(1, "°C", { props: { modifier } }), "F")?.diff, true, modifier);
    }
    assert.equal(tempConv(point(1, "°C", { props: { modifier: "effective" } }), "F")?.diff, false);
  });
});

describe("convertTemp", () => {
  test("converts both ways, to 3 decimals", () => {
    assert.equal(convertTemp(-40, { unit: "°F", diff: false }), -40);
    assert.equal(convertTemp(21.2, { unit: "°F", diff: false }), 70.16);
    assert.equal(convertTemp(72, { unit: "°C", diff: false }), 22.222);
    assert.equal(convertTemp(9, { unit: "Δ°C", diff: true }), 5);
  });
});
