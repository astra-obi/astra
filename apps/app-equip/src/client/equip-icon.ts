// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// equipIcon
//////////////////////////////////////////////////////////////////////////

/**
 * Return the icon of an asset of Novant type `type`, such as
 * "mech.vav": its family's, such as air for a VAV. A type no
 * family lists gets its service's icon, by its prefix, such as
 * power for "elec.ats"; else a plain box. The label beside the
 * icon names the exact type.
 */
export function equipIcon(type: string): string {
  return BY_TYPE.get(type) ?? BY_SERVICE[type.split(".")[0]] ?? OTHER;
}

//////////////////////////////////////////////////////////////////////////
// Families
//////////////////////////////////////////////////////////////////////////

/**
 * The families of equipment, each its icon and the Novant types
 * in it. A type is in one family at most.
 */
export const FAMILIES: readonly { icon: string; types: readonly string[] }[] = [
  // moves and conditions air
  { icon: "air-conditioning", types: [
    "mech.ahu", "mech.rtu", "mech.doas", "mech.mau", "mech.erv", "mech.hrv", "mech.crac",
    "mech.vav", "mech.cav", "mech.fcu", "mech.split_indoor", "mech.vrf_indoor", "mech.hp",
    "mech.damper", "mech.duct", "mech.filter", "mech.heat_wheel", "mech.humidifier",
    "mech.dehumidifier", "mech.evaporative_cooler", "mech.fume_hood", "mech.kitchen_hood",
  ] },
  { icon: "propeller", types: ["mech.fan"] },

  // makes heat
  { icon: "flame", types: [
    "mech.boiler", "mech.furnace", "mech.unit_heater", "mech.radiator", "mech.water_heater",
    "mech.hwcoil",
  ] },

  // makes or keeps cold, or rejects heat
  { icon: "snowflake", types: [
    "mech.chiller", "mech.ct", "mech.dry_cooler", "mech.cu", "mech.split_outdoor",
    "mech.vrf_outdoor", "mech.chwcoil", "mech.chilled_beam", "mech.thermal_storage",
    "mech.refrigerator",
  ] },

  // moves or holds water
  { icon: "droplet", types: [
    "mech.pump", "mech.valve", "mech.pipe", "mech.hx", "mech.tank", "mech.mwu",
  ] },

  // measures use
  { icon: "gauge", types: ["elec.meter", "mech.gas_meter", "mech.water_meter", "mech.btu_meter"] },

  // senses
  { icon: "radar", types: [
    "mech.sensor", "mech.tstat", "mech.iaq", "mech.occ", "mech.weather_station",
    "mech.gas_detector", "mech.leak_detector", "light.sensor",
  ] },

  // controls
  { icon: "cpu", types: ["mech.controller", "light.controller", "mech.vfd"] },
];

/** The icon of each service, by a type id's prefix: "elec". */
export const BY_SERVICE: Readonly<Record<string, string>> = {
  elec:  "bolt",
  light: "bulb",
  fire:  "fire-extinguisher",
  sec:   "shield-lock",
};

/** The icon of a type no family or service has. */
export const OTHER = "box";

/** Each family's icon, by type. */
const BY_TYPE = new Map(FAMILIES.flatMap((f) => f.types.map((t) => [t, f.icon])));
