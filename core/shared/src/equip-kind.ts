// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// equipIcon
//////////////////////////////////////////////////////////////////////////

/**
 * Return the icon of an asset of Novant type `type`, such as
 * "mech.vav": its family's, such as air for a VAV. A type no
 * family lists gets its service's icon, by its prefix, such as
 * power for "elec.ats"; else a plain box. It is the name of an
 * icon of the `icon()` of `@astra-obi/client/icon`.
 */
export function equipIcon(type: string): string {
  return equipKind(type).icon;
}

//////////////////////////////////////////////////////////////////////////
// equipKind
//////////////////////////////////////////////////////////////////////////

/** A kind of equipment: a family, a service, or other. */
export interface EquipKind {
  /** Name of the kind, plural: "Air", "Fans". */
  label: string;

  /** Name of its icon: "air-conditioning". */
  icon: string;
}

/**
 * Return the kind of an asset of Novant type `type`: its
 * family, such as Air for "mech.vav"; else its service, by its
 * prefix, such as Electrical for "elec.ats"; else Other. The
 * same as `equipIcon`, with a name.
 */
export function equipKind(type: string): EquipKind {
  return BY_TYPE.get(type) ?? SERVICES[type.split(".")[0]] ?? OTHER_KIND;
}

//////////////////////////////////////////////////////////////////////////
// Families
//////////////////////////////////////////////////////////////////////////

/**
 * @nodoc The families of equipment, each its icon and the Novant
 * types in it. A type is in one family at most.
 */
export const FAMILIES: readonly (EquipKind & { types: readonly string[] })[] = [
  // moves and conditions air
  { label: "Air", icon: "air-conditioning", types: [
    "mech.ahu", "mech.rtu", "mech.doas", "mech.mau", "mech.erv", "mech.hrv", "mech.crac",
    "mech.vav", "mech.cav", "mech.fcu", "mech.split_indoor", "mech.vrf_indoor", "mech.hp",
    "mech.damper", "mech.duct", "mech.filter", "mech.heat_wheel", "mech.humidifier",
    "mech.dehumidifier", "mech.evaporative_cooler", "mech.fume_hood", "mech.kitchen_hood",
  ] },
  { label: "Fans", icon: "propeller", types: ["mech.fan"] },

  // makes heat
  { label: "Heating", icon: "flame", types: [
    "mech.boiler", "mech.furnace", "mech.unit_heater", "mech.radiator", "mech.water_heater",
    "mech.hwcoil",
  ] },

  // makes or keeps cold, or rejects heat
  { label: "Cooling", icon: "snowflake", types: [
    "mech.chiller", "mech.ct", "mech.dry_cooler", "mech.cu", "mech.split_outdoor",
    "mech.vrf_outdoor", "mech.chwcoil", "mech.chilled_beam", "mech.thermal_storage",
    "mech.refrigerator",
  ] },

  // moves or holds water
  { label: "Water", icon: "droplet", types: [
    "mech.pump", "mech.valve", "mech.pipe", "mech.hx", "mech.tank", "mech.mwu",
  ] },

  // measures use
  { label: "Meters", icon: "gauge", types: ["elec.meter", "mech.gas_meter", "mech.water_meter", "mech.btu_meter"] },

  // senses
  { label: "Sensors", icon: "radar", types: [
    "mech.sensor", "mech.tstat", "mech.iaq", "mech.occ", "mech.weather_station",
    "mech.gas_detector", "mech.leak_detector", "light.sensor",
  ] },

  // controls
  { label: "Controls", icon: "cpu", types: ["mech.controller", "light.controller", "mech.vfd"] },
];

/** @nodoc The icon of each service, by its types' prefix. */
export const BY_SERVICE: Readonly<Record<string, string>> = {
  elec:  "bolt",
  light: "bulb",
  fire:  "fire-extinguisher",
  sec:   "shield-lock",
};

/** @nodoc The icon of a type no family or service has. */
export const OTHER = "box";

/** The kind of each service, from BY_SERVICE, by prefix. */
const SERVICES: Readonly<Record<string, EquipKind>> = {
  elec:  { label: "Electrical", icon: BY_SERVICE.elec },
  light: { label: "Lighting",   icon: BY_SERVICE.light },
  fire:  { label: "Fire",       icon: BY_SERVICE.fire },
  sec:   { label: "Security",   icon: BY_SERVICE.sec },
};

/** The kind of a type no family or service has. */
const OTHER_KIND: EquipKind = { label: "Other", icon: OTHER };

/** Each family's kind, by type. */
const BY_TYPE = new Map<string, EquipKind>(FAMILIES.flatMap((f) => f.types.map((t) => [t, { label: f.label, icon: f.icon }])));
