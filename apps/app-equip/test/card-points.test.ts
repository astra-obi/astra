// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Point } from "@astra-obi/shared/model";
import { cardPoints } from "../src/client/card-points.ts";

/** Return a point of type `type`, by default a number. */
function pt(id: string, type: string, kind: Point["kind"] = "num"): Point {
  return { id, name: id, type, addr: "av.1", kind, writable: false, props: {} };
}

/** Return the ids of the run point and values of its card. */
function ids(type: string, points: Point[], max?: number): [string | undefined, string[]] {
  const c = cardPoints(type, points, max);
  return [c.run?.id, c.vals.map((p) => p.id)];
}

describe("cardPoints", () => {
  test("takes its run sensor apart, then the first values its schematic shows", () => {
    assert.deepEqual(ids("mech.ahu", [
      pt("sat", "discharge_air_temp_sensor"),
      pt("run-cmd", "fan_run_cmd", "bool"),
      pt("run", "fan_run_sensor", "bool"),
      pt("oat", "outside_air_temp_sensor"),
      pt("rat", "return_air_temp_sensor"),
      pt("mat", "mixed_air_temp_sensor"),
    ]), ["run", ["oat", "rat", "mat"]]);
  });

  test("takes a run command if it has no run sensor, and any equipment's", () => {
    assert.deepEqual(ids("generic", [pt("speed", "pump_speed_cmd"), pt("run", "pump_run_cmd", "bool")]),
      ["run", ["speed"]]);
  });

  test("a number is never its run status, and some have none", () => {
    assert.deepEqual(ids("generic", [pt("co2", "zone_co2_sensor"), pt("run", "run_sensor")]),
      [undefined, ["co2", "run"]]);
  });

  test("shows at most `max` values", () => {
    assert.deepEqual(ids("generic", [pt("a", "a_sensor"), pt("b", "b_sensor"), pt("c", "c_sensor")], 2),
      [undefined, ["a", "b"]]);
  });
});
