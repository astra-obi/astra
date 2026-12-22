// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point } from "@astra-obi/shared/model";

//////////////////////////////////////////////////////////////////////////
// schematicPoints
//////////////////////////////////////////////////////////////////////////

/**
 * Return the points of an asset of Novant type `assetType` that
 * its schematic shows, out of all its `points`: the few that say
 * how it is running, such as a VAV's space temperature and its
 * setpoint, airflow, damper, and reheat valve.
 *
 * Controllers often hold several copies of one value: the one in
 * control now, a local one, one from the BAS, and limits and
 * alarms around it. The schematic shows one: the one in control
 * now if it is marked so, else the plain one. Limits, alarms,
 * and setpoints for when a space is empty are left out. A point
 * for heating and one for cooling, or one per stage, are both
 * shown.
 *
 * Types we know list the point types to show, in order. Other
 * types show one point of each type they have, the sensor of a
 * command if it has both, in the order of their points.
 */
export function schematicPoints(assetType: string, points: readonly Point[]): Point[] {
  const main = points.filter(isMain);
  const slots = SLOTS[assetType];
  if (slots === undefined) {
    return bestOfEach(main.filter((p) => !hasSensor(p, main)));
  }
  return slots.flatMap((slot) => {
    for (const type of typeof slot === "string" ? [slot] : slot) {
      const found = bestOfEach(main.filter((p) => p.type === type));
      if (found.length > 0) {
        return found;
      }
    }
    return [];
  });
}

/**
 * Return true if point `p` might be what a schematic shows: not
 * an alarm, a limit, an offset, a runtime, a simulation, or a
 * setpoint for when a space is empty or on standby.
 */
function isMain(p: Point): boolean {
  const { modifier, limit, schedule, simulation } = p.props;
  return limit === undefined
    && simulation === undefined
    && !["alarm", "offset", "runtime"].includes(modifier ?? "")
    && !["unoccupied", "standby"].includes(schedule ?? "");
}

/**
 * Return the best point of each kind in `points`, in the order
 * the kinds first appear. Points are the same kind if they share
 * a type, mode, stage, and direction; a point per phase is the
 * same kind as the total.
 */
function bestOfEach(points: readonly Point[]): Point[] {
  const best = new Map<string, Point>();
  for (const p of points) {
    const key = [p.type, p.props.mode, p.props.stage, p.props.direction].join("|");
    const had = best.get(key);
    if (had === undefined || rank(p) < rank(had)) {
      best.set(key, p);
    }
  }
  return [...best.values()];
}

/**
 * Return how much point `p` is preferred among copies of one
 * value, lower first: the one in control now, the plain one, the
 * one for when a space is in use, then a local one; a single
 * phase after all of those.
 */
function rank(p: Point): number {
  const { modifier, schedule, phase } = p.props;
  const copy = modifier === "effective" ? 0
    : modifier === "local" ? 3
    : schedule !== undefined ? 2
    : 1;
  const onePhase = phase !== undefined && !WHOLE_PHASES.includes(phase);
  return copy + (onePhase ? 10 : 0);
}

/**
 * Return true if point `p` is a command, such as "damper_cmd",
 * and `points` has its sensor too: "damper_sensor", or for a
 * speed, "fan_speed_feedback_sensor".
 */
function hasSensor(p: Point, points: readonly Point[]): boolean {
  if (!p.type.endsWith("_cmd")) {
    return false;
  }
  const base = p.type.slice(0, -"_cmd".length);
  const sensors = [`${base}_sensor`, `${base}_feedback_sensor`];
  return points.some((x) => sensors.includes(x.type));
}

//////////////////////////////////////////////////////////////////////////
// Slots
//////////////////////////////////////////////////////////////////////////

/**
 * A place on a schematic: a point type, or a list of them to
 * use the first the asset has, such as a damper's position, or
 * else its command.
 */
type Slot = string | readonly string[];

/** Phases that stand for all three: the total or an average. */
const WHOLE_PHASES = ["total", "avg", "line_avg"];

/** Slots of an air terminal: a VAV or CAV box. */
const TERMINAL: readonly Slot[] = [
  "zone_air_temp_sensor",
  "zone_air_temp_setpoint",
  "discharge_air_temp_sensor",
  "inlet_air_temp_sensor",
  "discharge_air_flow_sensor",
  "discharge_air_flow_setpoint",
  ["damper_sensor", "damper_cmd"],
  ["hot_water_valve_sensor", "hot_water_valve_cmd", "reheat_cmd"],
  ["fan_run_sensor", "fan_run_cmd"],
  "zone_co2_sensor",
  ["occ_mode_sensor", "occ_mode_cmd"],
  ["hvac_mode_sensor", "hvac_mode_cmd"],
];

/**
 * Slots of an air handler: an AHU, RTU, DOAS, a packaged heat
 * pump, and the like.
 */
const AIR_HANDLER: readonly Slot[] = [
  "outside_air_temp_sensor",
  "return_air_temp_sensor",
  "mixed_air_temp_sensor",
  "discharge_air_temp_sensor",
  "discharge_air_temp_setpoint",
  "zone_air_temp_sensor",
  "zone_air_temp_setpoint",
  ["supply_air_pressure_sensor", "discharge_air_pressure_sensor"],
  ["supply_air_pressure_setpoint", "discharge_air_pressure_setpoint"],
  "discharge_air_flow_sensor",
  "outside_air_flow_sensor",
  ["discharge_fan_run_sensor", "fan_run_sensor", "discharge_fan_run_cmd", "fan_run_cmd"],
  ["fan_speed_feedback_sensor", "supply_fan_speed_cmd", "fan_speed_cmd"],
  ["return_fan_run_sensor", "return_fan_run_cmd"],
  "return_fan_speed_cmd",
  ["outside_damper_sensor", "outside_damper_cmd", "economizing_damper_sensor", "economizing_damper_cmd"],
  ["chilled_water_valve_sensor", "chilled_water_valve_cmd"],
  ["hot_water_valve_sensor", "hot_water_valve_cmd"],
  ["preheat_valve_sensor", "preheat_valve_cmd"],
  ["compressor_run_sensor", "compressor_run_cmd"],
  ["heat_stage_sensor", "heat_stage_cmd"],
  ["entering_condenser_water_temp_sensor", "entering_water_temp_sensor"],
  ["leaving_condenser_water_temp_sensor", "leaving_water_temp_sensor"],
  "filter_pressure_sensor",
  "return_air_co2_sensor",
  ["occ_mode_sensor", "occ_mode_cmd"],
  ["hvac_mode_sensor", "hvac_mode_cmd"],
];

/**
 * Slots of a unit in the space it serves: a fan coil, unit
 * heater, or split or VRF indoor unit.
 */
const ZONE_UNIT: readonly Slot[] = [
  "zone_air_temp_sensor",
  "zone_air_temp_setpoint",
  "discharge_air_temp_sensor",
  ["fan_run_sensor", "fan_run_cmd"],
  ["fan_speed_feedback_sensor", "fan_speed_cmd"],
  ["chilled_water_valve_sensor", "chilled_water_valve_cmd"],
  ["hot_water_valve_sensor", "hot_water_valve_cmd"],
  ["compressor_run_sensor", "compressor_run_cmd"],
  ["occ_mode_sensor", "occ_mode_cmd"],
  ["hvac_mode_sensor", "hvac_mode_cmd"],
];

/** Slots of a chiller. */
const CHILLER: readonly Slot[] = [
  ["run_sensor", "run_cmd", "enable_sensor", "enable_cmd"],
  ["leaving_chilled_water_temp_sensor", "supply_chilled_water_temp_sensor"],
  "leaving_chilled_water_temp_setpoint",
  ["entering_chilled_water_temp_sensor", "return_chilled_water_temp_sensor"],
  "entering_condenser_water_temp_sensor",
  "leaving_condenser_water_temp_sensor",
  "chilled_water_flow_sensor",
  "load_sensor",
  ["compressor_run_sensor", "compressor_run_cmd"],
  "elec_power_sensor",
  "efficiency_sensor",
];

/** Slots of a boiler. */
const BOILER: readonly Slot[] = [
  ["run_sensor", "run_cmd", "enable_sensor", "enable_cmd"],
  ["leaving_hot_water_temp_sensor", "supply_hot_water_temp_sensor"],
  "leaving_hot_water_temp_setpoint",
  ["entering_hot_water_temp_sensor", "return_hot_water_temp_sensor"],
  "hot_water_flow_sensor",
  "hot_water_diff_pressure_sensor",
  "hot_water_diff_pressure_setpoint",
  ["hot_water_valve_sensor", "hot_water_valve_cmd"],
  "load_sensor",
];

/** Slots of a pump. */
const PUMP: readonly Slot[] = [
  ["pump_run_sensor", "pump_run_cmd"],
  ["pump_speed_feedback_sensor", "pump_speed_cmd"],
  "chilled_water_diff_pressure_sensor",
  "chilled_water_diff_pressure_setpoint",
  "hot_water_diff_pressure_sensor",
  "hot_water_diff_pressure_setpoint",
  "elec_power_sensor",
];

/** Slots of an electrical meter. */
const ELEC_METER: readonly Slot[] = [
  "elec_power_sensor",
  "elec_demand_sensor",
  "elec_energy_sensor",
  "elec_current_sensor",
  "elec_voltage_sensor",
  "elec_power_factor_sensor",
  "elec_frequency_sensor",
];

/** Slots of each asset type we know, by its Novant type. */
const SLOTS: Readonly<Record<string, readonly Slot[]>> = {
  "mech.vav": TERMINAL,
  "mech.cav": TERMINAL,
  "mech.ahu": AIR_HANDLER,
  "mech.rtu": AIR_HANDLER,
  "mech.doas": AIR_HANDLER,
  "mech.mau": AIR_HANDLER,
  "mech.erv": AIR_HANDLER,
  "mech.hrv": AIR_HANDLER,
  "mech.fcu": ZONE_UNIT,
  "mech.hp": AIR_HANDLER,
  "mech.unit_heater": ZONE_UNIT,
  "mech.split_indoor": ZONE_UNIT,
  "mech.vrf_indoor": ZONE_UNIT,
  "mech.chiller": CHILLER,
  "mech.boiler": BOILER,
  "mech.pump": PUMP,
  "elec.meter": ELEC_METER,
};
