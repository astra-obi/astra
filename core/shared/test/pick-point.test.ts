// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { alarmPoints, pickEach, pickPoint } from "../src/internal/pick-point.ts";
import type { Point } from "../src/model.ts";

/** Return a number point with type `type` and props `props`. */
function pt(id: string, type: string, props: Record<string, string> = {}): Point {
  return { id, name: id, type, addr: "av.1", kind: "num", writable: false, props };
}

describe("pickPoint", () => {
  test("prefers the point in control now, then the plain one", () => {
    const points = [
      pt("local", "zone_air_temp_setpoint", { modifier: "local" }),
      pt("occupied", "zone_air_temp_setpoint", { schedule: "occupied" }),
      pt("plain", "zone_air_temp_setpoint"),
    ];
    assert.equal(pickPoint(points, ["zone_air_temp_setpoint"])?.id, "plain");
    const active = pt("active", "zone_air_temp_setpoint", { modifier: "effective" });
    assert.equal(pickPoint([...points, active], ["zone_air_temp_setpoint"])?.id, "active");
  });

  test("never picks an alarm, a limit, or a setpoint for an empty space", () => {
    const points = [
      pt("alarm", "discharge_air_flow_sensor", { modifier: "alarm" }),
      pt("max", "discharge_air_flow_sensor", { limit: "max" }),
      pt("unocc", "zone_air_temp_setpoint", { schedule: "unoccupied" }),
    ];
    assert.equal(pickPoint(points, ["discharge_air_flow_sensor", "zone_air_temp_setpoint"]), undefined);
  });

  test("prefers a point for the whole over one for a mode or phase", () => {
    const sps = [
      pt("cooling", "zone_air_temp_setpoint", { mode: "cooling", modifier: "effective" }),
      pt("plain", "zone_air_temp_setpoint"),
    ];
    assert.equal(pickPoint(sps, ["zone_air_temp_setpoint"])?.id, "plain");
    const power = [pt("l1", "elec_power_sensor", { phase: "l1" }), pt("total", "elec_power_sensor", { phase: "total" })];
    assert.equal(pickPoint(power, ["elec_power_sensor"])?.id, "total");
  });

  test("uses the first of the types the points have", () => {
    const points = [pt("cmd", "damper_cmd"), pt("sensor", "damper_sensor")];
    assert.equal(pickPoint(points, ["damper_sensor", "damper_cmd"])?.id, "sensor");
    assert.equal(pickPoint([points[0]], ["damper_sensor", "damper_cmd"])?.id, "cmd");
  });
});

describe("alarmPoints", () => {
  test("finds the alarms of the given types", () => {
    const points = [
      pt("alarm", "discharge_air_flow_sensor", { modifier: "alarm" }),
      pt("flow", "discharge_air_flow_sensor"),
      pt("other", "fan_run_sensor", { modifier: "alarm" }),
    ];
    assert.deepEqual(alarmPoints(points, ["discharge_air_flow_sensor"]).map((p) => p.id), ["alarm"]);
  });
});

describe("pickEach", () => {
  test("picks one of each kind, in the order the kinds appear", () => {
    const points = [
      pt("temp-local", "zone_air_temp_sensor", { modifier: "local" }),
      pt("flow", "discharge_air_flow_sensor"),
      pt("temp", "zone_air_temp_sensor", { modifier: "effective" }),
      pt("flow-max", "discharge_air_flow_sensor", { limit: "max" }),
    ];
    assert.deepEqual(pickEach(points).map((p) => p.id), ["temp", "flow"]);
  });

  test("keeps a point for each mode or stage apart", () => {
    const points = [pt("cool", "zone_air_temp_setpoint", { mode: "cooling" }),
      pt("heat", "zone_air_temp_setpoint", { mode: "heating" })];
    assert.deepEqual(pickEach(points).map((p) => p.id), ["cool", "heat"]);
  });

  test("leaves out a command if it has its sensor", () => {
    const points = [pt("cmd", "damper_cmd"), pt("pos", "damper_sensor"), pt("run", "fan_run_cmd")];
    assert.deepEqual(pickEach(points).map((p) => p.id), ["pos", "run"]);
  });
});
