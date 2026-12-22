// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Point } from "@astra-obi/shared/model";
import { schematicPoints } from "../src/client/schematic-points.ts";

/** Return a number point with type `type` and props `props`. */
function pt(id: string, type: string, props: Record<string, string> = {}): Point {
  return { id, name: id, type, addr: "av.1", kind: "num", writable: false, props };
}

/** Return the ids of the points of a `type` asset shown. */
function shown(type: string, points: Point[]): string[] {
  return schematicPoints(type, points).map((p) => p.id);
}

/** A Trane VAV's points, as Novant has them, in its order. */
const VAV = [
  pt("high-flow-alarm", "discharge_air_flow_sensor", { limit: "max", modifier: "alarm" }),
  pt("temp-local", "zone_air_temp_sensor"),
  pt("temp-active", "zone_air_temp_sensor", { modifier: "effective" }),
  pt("sp-local", "zone_air_temp_setpoint", { modifier: "local" }),
  pt("co2-active", "zone_co2_sensor", { modifier: "effective" }),
  pt("dat", "discharge_air_temp_sensor"),
  pt("co2-local", "zone_co2_sensor"),
  pt("sp-bas", "zone_air_temp_setpoint"),
  pt("sp-active", "zone_air_temp_setpoint", { modifier: "effective" }),
  pt("sat", "inlet_air_temp_sensor"),
  pt("flow", "discharge_air_flow_sensor"),
  pt("flow-sp", "discharge_air_flow_setpoint", { modifier: "effective" }),
  pt("flow-min", "discharge_air_flow_setpoint", { limit: "min" }),
  pt("pressure", "discharge_air_velocity_pressure_sensor"),
  pt("damper-cmd", "damper_cmd"),
  pt("damper", "damper_sensor"),
  pt("valve-cmd", "hot_water_valve_cmd"),
  pt("valve", "hot_water_valve_sensor"),
  pt("cool-sp", "zone_air_temp_setpoint", { mode: "cooling", modifier: "effective" }),
  pt("heat-sp", "zone_air_temp_setpoint", { mode: "heating", modifier: "effective" }),
  pt("unocc-cool-sp", "zone_air_temp_setpoint", { mode: "cooling", schedule: "unoccupied" }),
  pt("occ", "occ_mode_sensor"),
];

describe("schematicPoints", () => {
  test("a VAV shows one of each of its slots, in their order", () => {
    assert.deepEqual(shown("mech.vav", VAV), [
      "temp-active",
      "sp-active", "cool-sp", "heat-sp",
      "dat", "sat", "flow", "flow-sp", "damper", "valve",
      "co2-active", "occ",
    ]);
  });

  test("a slot uses its command if the asset has no sensor", () => {
    const points = [pt("damper-cmd", "damper_cmd"), pt("temp", "zone_air_temp_sensor")];
    assert.deepEqual(shown("mech.vav", points), ["temp", "damper-cmd"]);
  });

  test("the plain point wins over a local one or one for a schedule", () => {
    const points = [
      pt("local", "zone_air_temp_setpoint", { modifier: "local" }),
      pt("occupied", "zone_air_temp_setpoint", { schedule: "occupied" }),
      pt("plain", "zone_air_temp_setpoint"),
    ];
    assert.deepEqual(shown("mech.vav", points), ["plain"]);
  });

  test("a point is shown for each stage", () => {
    const points = [
      pt("c1", "compressor_run_sensor", { stage: "1" }),
      pt("c2", "compressor_run_sensor", { stage: "2" }),
    ];
    assert.deepEqual(shown("mech.rtu", points), ["c1", "c2"]);
  });

  test("a meter shows the total over each phase", () => {
    const points = [
      pt("l1", "elec_power_sensor", { phase: "l1" }),
      pt("total", "elec_power_sensor", { phase: "total" }),
      pt("l2", "elec_power_sensor", { phase: "l2" }),
    ];
    assert.deepEqual(shown("elec.meter", points), ["total"]);
  });

  test("a type we don't know shows one of each of its types", () => {
    assert.deepEqual(shown("mech.iaq", VAV), [
      "temp-active", "sp-active", "co2-active", "dat", "sat", "flow", "flow-sp",
      "pressure", "damper", "valve", "cool-sp", "heat-sp", "occ",
    ]);
  });
});
