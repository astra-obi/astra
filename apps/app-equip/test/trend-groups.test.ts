// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Point } from "@astra-obi/shared/model";
import { trendGroups, unitTitle } from "../src/client/trend-groups.ts";

/** Return a number point in `unit`, or a bool point if none. */
function pt(id: string, unit?: string): Point {
  return { id, name: id, type: "x", addr: "av.1", kind: unit === undefined ? "bool" : "num", writable: false,
    unit, props: {} };
}

describe("trendGroups", () => {
  test("groups number points by unit, in the order the units come", () => {
    const groups = trendGroups([pt("t1", "°C"), pt("flow", "L/s"), pt("on"), pt("t2", "°C")], 4, 6);
    assert.deepEqual(groups.map((g) => [g.title, g.points.map((p) => p.id)]), [
      ["Temperature", ["t1", "t2"]],
      ["Airflow", ["flow"]],
    ]);
  });

  test("numbers the groups after the first when a unit has more points than fit one", () => {
    const temps = ["a", "b", "c", "d", "e"].map((id) => pt(id, "°F"));
    const groups = trendGroups(temps, 2, 6);
    assert.deepEqual(groups.map((g) => [g.title, g.points.length]), [
      ["Temperature", 2],
      ["Temperature (2)", 2],
      ["Temperature (3)", 1],
    ]);
  });

  test("stops at the most groups", () => {
    const groups = trendGroups([pt("a", "°C"), pt("b", "%"), pt("c", "ppm")], 4, 2);
    assert.deepEqual(groups.map((g) => g.title), ["Temperature", "Positions"]);
  });
});

describe("unitTitle", () => {
  test("names the units we know, however they are written", () => {
    assert.equal(unitTitle("°C"), "Temperature");
    assert.equal(unitTitle("deg F"), "Temperature");
    assert.equal(unitTitle("cfm"), "Airflow");
    assert.equal(unitTitle("%"), "Positions");
    assert.equal(unitTitle("%RH"), "Humidity");
    assert.equal(unitTitle("ppm"), "CO₂");
    assert.equal(unitTitle("inWC"), "Pressure");
  });

  test("a unit we don't know is its own heading, and no unit is Values", () => {
    assert.equal(unitTitle("rpm"), "rpm");
    assert.equal(unitTitle(""), "Values");
  });
});
