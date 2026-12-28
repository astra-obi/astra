// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point, Space } from "../model.ts";
import type { Proj } from "../proj.ts";
import { feederLinks } from "./feeds.ts";
import { alarmPoints, pickPoint } from "./pick-point.ts";
import type { PlacedTag, PlacedTile, Schematic, SchematicTone } from "./schematic.ts";

//////////////////////////////////////////////////////////////////////////
// terminalLayout
//////////////////////////////////////////////////////////////////////////

/**
 * Return the schematic of air terminal `asset`, such as a VAV,
 * from its `points`.
 *
 * It draws one duct, left to right: the inlet, then a part for
 * each of `PARTS` the asset has points for, then the outlet.
 * Each part's value is tagged above the duct, and sensors are
 * tagged below it. The space it serves comes after the outlet,
 * as the air does, with its temperature and setpoint.
 *
 * Every tag is at least two cells from the next one in its row,
 * so tags never crowd each other.
 */
export function terminalLayout(proj: Proj, asset: Asset, points: readonly Point[]): Schematic {
  const pick = (types: readonly string[] | undefined) =>
    types === undefined ? undefined : pickPoint(points, types);
  const lane: LaneTile[] = [];
  const above: Tag[] = [];
  const below: Tag[] = [];
  const overlays: Overlay[] = [];

  // Badge column `col` if the asset has an alarm on `types`.
  const alarm = (col: number, types: readonly string[]) => {
    const found = alarmPoints(points, types)[0];
    if (found !== undefined) overlays.push({ tile: "alarm", col, point: found });
  };

  // The inlet: an open end, then a duct with a probe if there is
  // an inlet temperature.
  const inlet = pick(INLET_TEMP);
  lane.push({ tile: "duct-end" }, { tile: "duct" });
  if (inlet !== undefined) {
    overlays.push({ tile: "probe", col: 1, point: inlet });
    below.push({ col: 1, point: inlet, label: "Inlet air" });
    alarm(1, INLET_TEMP);
  }

  // Each part, with a length of duct on each side, so its tags
  // sit three cells from the next part's. A sensor tagged after
  // a part waits until the next part is placed, so its tag can
  // go half way between them.
  const mains = new Map<string, Point | undefined>();
  const named = ["Airflow"];
  let warmed: number | undefined;
  let coil: number | undefined;
  let after: { from: number; point: Point; label: string } | undefined;
  for (const part of PARTS) {
    const main = pick(part.main);
    const sensor = pick(part.below);
    mains.set(part.tile, main);
    if (main === undefined && sensor === undefined) continue;
    if (part.title !== undefined) named.push(part.title);
    const col = lane.length + 1;
    if (after !== undefined) below.push({ ...after, col: (after.from + col) / 2 });
    after = undefined;
    if (part.warms) warmed = lane.length + 1;
    if (part.tile === "coil") coil = col;
    lane.push({ tile: "duct" }, { tile: part.tile, tone: part.tone, main }, { tile: "duct" });
    if (main !== undefined) above.push({ col, point: main, label: part.label });
    if (sensor !== undefined) {
      const tag = { point: sensor, label: part.belowLabel ?? "" };
      if (part.belowAfter) after = { ...tag, from: col };
      else below.push({ ...tag, col });
    }
    alarm(col, [...part.main, ...part.below ?? []]);
  }

  // The outlet: a duct with a probe if there is a discharge
  // temperature, then an open end turned to face right. The
  // probe's tag stays two cells from the last one below, and
  // from a tag waiting to go half way to it.
  const discharge = pick(DISCHARGE_TEMP);
  const last = below.at(-1);
  while (discharge !== undefined && last !== undefined && lane.length - last.col < 2) {
    lane.push({ tile: "duct" });
  }
  while (discharge !== undefined && after !== undefined && lane.length - after.from < 4) {
    lane.push({ tile: "duct" });
  }
  const probeCol = lane.length;
  lane.push({ tile: "duct" }, { tile: "duct-end", outlet: true });
  if (after !== undefined) {
    const end = discharge === undefined ? probeCol + 1 : probeCol;
    below.push({ ...after, col: (after.from + end) / 2 });
  }
  if (discharge !== undefined) {
    overlays.push({ tile: "probe", col: probeCol, point: discharge });
    below.push({ col: probeCol, point: discharge, label: "Discharge air" });
    alarm(probeCol, DISCHARGE_TEMP);
  }

  // Ducts show air moving while the fan runs, or else while
  // there is airflow, or else while the damper is open.
  const moving = mains.get("fan") ?? pick(AIRFLOW) ?? mains.get("damper");

  // Air takes its inlet temperature until a part that warms it,
  // and its discharge temperature from that part on. With no
  // such part, it is the same air all the way through.
  const tempAt = (col: number) => warmed === undefined ? discharge ?? inlet
    : col < warmed ? inlet : discharge;

  const row = { above: 0, lane: 1, below: 2 };
  const tiles: PlacedTile[] = [];
  lane.forEach((t, col) => tiles.push({
    tile: t.tile, col, row: row.lane, turn: t.outlet ? 180 : 0, tone: t.tone ?? "supply",
    ...t.outlet ? { reverse: true } : {},
    slots: slots({ main: t.tile === "duct" || t.tile === "duct-end" ? moving : t.main, air: tempAt(col) }),
  }));
  for (const o of overlays) {
    tiles.push({ tile: o.tile, col: o.col, row: row.lane, turn: 0, slots: { main: o.point.id } });
  }

  // The space it serves, where the air goes, just past the
  // outlet.
  let cols = lane.length;
  const zoneTemp = pick(ZONE_TEMP);
  const zoneSp = pick(ZONE_SP);
  if (zoneTemp !== undefined || zoneSp !== undefined) {
    const space = servedSpace(proj, asset);
    tiles.push({
      tile: "space", col: cols, row: row.lane, turn: 0, label: space?.name,
      ...space === undefined ? {} : { labelIcon: SPACE_ICONS[space.type] ?? "map-pin" },
      slots: slots({ main: zoneTemp, sp: zoneSp }),
    });
    cols += SPACE_COLS;
  }

  const tags: PlacedTag[] = [
    ...above.map((t) => ({ col: t.col, row: row.above, pointId: t.point.id, label: t.label, align: "bottom" as const })),
    ...below.map((t) => ({ col: t.col, row: row.below, pointId: t.point.id, label: t.label, align: "top" as const })),
  ];
  const links = feederLinks(proj, asset, {
    inlet: { col: 0, row: row.lane },
    ...coil === undefined ? {} : { heat: { col: coil, row: row.lane } },
  });
  return { title: sayList(named), cols, rows: 3, tiles, tags, links };
}

//////////////////////////////////////////////////////////////////////////
// handlerLayout
//////////////////////////////////////////////////////////////////////////

/**
 * Return the schematic of air handler `asset`, such as an AHU,
 * from its `points`.
 *
 * Its supply duct runs left to right: outside air in, through
 * its outside damper, then a part for each of `HANDLER_PARTS`
 * it has points for, then out past its discharge sensors. It
 * shows no space, as an air handler feeds its terminal units,
 * not a space.
 *
 * An air handler with a return fan, return air temperature, or
 * return or exhaust damper has a return duct too, above the
 * supply, which runs right to left: in from the space, through
 * the return fan, to the mixing box, and out past the exhaust
 * damper. The mixing box joins the two, with the return damper
 * between them.
 *
 * Supply parts are tagged above the supply duct, and its sensors
 * below it. Return parts and sensors are tagged above the return
 * duct, so its probes are turned to point up. Tags in a row are
 * at least three cells apart, so their text has room, but the
 * return damper's sits beside the mixing box, a little nearer.
 */
export function handlerLayout(proj: Proj, asset: Asset, points: readonly Point[]): Schematic {
  const pick = (types: readonly string[]) => pickPoint(points, types);
  const lane: LaneTile[] = [];
  const band: Tag[] = [];
  const below: Tag[] = [];
  const top: Tag[] = [];
  const overlays: Overlay[] = [];

  const supplyFan = pick(SUPPLY_FAN) ?? pick(SUPPLY_FAN_SPEED);
  const returnFan = pick(RETURN_FAN) ?? pick(RETURN_FAN_SPEED);
  const outsideDamper = pick(OUTSIDE_DAMPER);
  const returnDamper = pick(RETURN_DAMPER);
  const exhaustDamper = pick(EXHAUST_DAMPER);
  const outside = pick(OUTSIDE_TEMP);
  const mixed = pick(MIXED_TEMP);
  const ret = pick(RETURN_TEMP);
  const discharge = pick(DISCHARGE_TEMP);
  const hasReturn = [returnFan, returnDamper, exhaustDamper, ret].some((p) => p !== undefined);
  // With a return duct, the supply duct's tags sit in the lower
  // of two rows between the ducts, so they have room to breathe.
  const row = hasReturn ? { top: 0, ret: 1, band: 3, lane: 4, below: 5 } : { top: 0, ret: 0, band: 0, lane: 1, below: 2 };

  // Badge column `col` of row `r` if it has an alarm on `types`.
  const alarm = (col: number, types: readonly string[], r = row.lane) => {
    const found = alarmPoints(points, types)[0];
    if (found !== undefined) overlays.push({ tile: "alarm", col, row: r, point: found });
  };

  // Probe column `col` of the supply duct for the first of
  // `types` it has, tagged below it as `label`.
  const probe = (col: number, types: readonly string[], label: string) => {
    const point = pick(types);
    if (point === undefined) return;
    overlays.push({ tile: "probe", col, point });
    below.push({ col, point, label });
    alarm(col, types);
  };

  // Outside air in, through the outside damper. Its column
  // holds the exhaust damper on the return duct, so there is
  // one if either damper is.
  lane.push({ tile: "duct-end" }, { tile: "duct" });
  probe(1, OUTSIDE_TEMP, "Outside air");
  let damperCol: number | undefined;
  if (outsideDamper !== undefined || (hasReturn && exhaustDamper !== undefined)) {
    damperCol = lane.length + 1;
    const damper = outsideDamper === undefined ? { tile: "duct" }
      : { tile: "damper", tone: "outside" as const, main: outsideDamper };
    lane.push({ tile: "duct" }, damper, { tile: "duct" });
    if (outsideDamper !== undefined) band.push({ col: damperCol, point: outsideDamper, label: "Outside damper" });
    alarm(damperCol, OUTSIDE_DAMPER);
  }

  // The mixing box, then two lengths of duct, the first with
  // the mixed air probe. The return damper's tag goes beside
  // the box, over the gap between them.
  let mix: number | undefined;
  if (hasReturn) {
    mix = lane.length;
    lane.push({ tile: "mixing-box" }, { tile: "duct" }, { tile: "duct" });
    probe(mix + 1, MIXED_TEMP, "Mixed air");
    if (returnDamper !== undefined) band.push({ col: mix + 1.5, point: returnDamper, label: "Return damper" });
  }

  // Each part it has a point for, with a length of duct on each
  // side, as for a VAV. A part with no state of its own, like a
  // filter, flows while the supply fan runs.
  let warmed: number | undefined;
  const coils: { heat?: number; cool?: number } = {};
  for (const part of HANDLER_PARTS) {
    const own = part.main === undefined ? undefined : pick(part.main);
    const tagged = (part.tag === undefined ? undefined : pick(part.tag)) ?? own;
    if (tagged === undefined) continue;
    const col = lane.length + 1;
    if (part.warms) warmed ??= col;
    if (part.tile === "coil") coils[part.tone === "cool" ? "cool" : "heat"] = col;
    lane.push({ tile: "duct" }, { tile: part.tile, tone: part.tone, main: part.main === undefined ? supplyFan : own },
      { tile: "duct" });
    band.push({ col, point: tagged, label: part.label });
    alarm(col, [...part.main ?? [], ...part.tag ?? []]);
  }

  // The discharge sensors, the first on the duct just past the
  // last part, each three cells from the last tag below. Then
  // room on the return duct for its fan and probe past the
  // mixing box, and the outlet.
  for (const [types, label] of DISCHARGE_PROBES) {
    if (pick(types) === undefined) continue;
    const col = Math.max(lane.length - 1, (below.at(-1)?.col ?? -3) + 3);
    while (lane.length <= col) lane.push({ tile: "duct" });
    probe(col, types, label);
  }
  while (mix !== undefined && lane.length < mix + (returnFan === undefined ? 3 : 6)) lane.push({ tile: "duct" });
  const outlet = lane.length;
  lane.push({ tile: "duct-end", outlet: true });

  // Air takes the outside air temperature up to the mixing box,
  // the return air temperature in it, and the mixed air
  // temperature after it, until a part that changes it; then the
  // discharge temperature.
  const tempAt = (col: number) => {
    if (warmed !== undefined && col >= warmed) return discharge;
    if (mix === undefined) return outside ?? (warmed === undefined ? discharge : undefined);
    if (col < mix) return outside;
    if (col === mix) return ret;
    return mixed ?? (warmed === undefined ? discharge : undefined);
  };

  const tiles: PlacedTile[] = [];
  lane.forEach((t, col) => {
    const duct = t.tile === "duct" || t.tile === "duct-end" || t.tile === "mixing-box";
    tiles.push({
      tile: t.tile, col, row: t.tile === "mixing-box" ? row.ret : row.lane, turn: t.outlet ? 180 : 0,
      tone: t.tone ?? (mix !== undefined && col < mix ? "outside" : "supply"),
      ...t.outlet ? { reverse: true } : {},
      slots: slots({
        main: duct ? supplyFan : t.main,
        ...t.tile === "mixing-box" ? { damper: returnDamper } : {},
        air: tempAt(col),
      }),
    });
  });

  // The return duct, right to left from above the outlet: in
  // from the space, past the return air probe and return fan,
  // flipped to face the way the air goes, over the mixing box,
  // and out past the exhaust damper.
  if (mix !== undefined) {
    const moving = returnFan ?? supplyFan;
    const fanCol = returnFan === undefined ? undefined : outlet - 4;
    for (let col = 0; col <= outlet; col++) {
      if (col === mix) continue;
      const tone: SchematicTone = col < mix ? "exhaust" : "return";
      const part: LaneTile = col === fanCol ? { tile: "fan", tone: "return", main: returnFan }
        : col === damperCol && exhaustDamper !== undefined ? { tile: "damper", tone, main: exhaustDamper }
        : { tile: col === 0 || col === outlet ? "duct-end" : "duct", tone, main: moving };
      tiles.push({
        tile: part.tile, col, row: row.ret, turn: col === outlet ? 180 : 0, tone: part.tone,
        ...col === outlet ? {} : col === fanCol ? { flip: true } : { reverse: true },
        slots: slots({ main: part.main, air: ret }),
      });
    }
    if (fanCol !== undefined) {
      top.push({ col: fanCol, point: pick(RETURN_FAN_SPEED) ?? returnFan!, label: "Return fan" });
      alarm(fanCol, [...RETURN_FAN, ...RETURN_FAN_SPEED], row.ret);
    }
    if (damperCol !== undefined && exhaustDamper !== undefined) {
      top.push({ col: damperCol, point: exhaustDamper, label: "Exhaust damper" });
      alarm(damperCol, EXHAUST_DAMPER, row.ret);
    }
    if (ret !== undefined) {
      overlays.push({ tile: "probe", col: outlet - 1, row: row.ret, turn: 180, point: ret });
      top.push({ col: outlet - 1, point: ret, label: "Return air" });
      alarm(outlet - 1, RETURN_TEMP, row.ret);
    }
  }
  for (const o of overlays) {
    tiles.push({ tile: o.tile, col: o.col, row: o.row ?? row.lane, turn: o.turn ?? 0, slots: { main: o.point.id } });
  }

  const place = (tags: Tag[], r: number, align: PlacedTag["align"]) =>
    tags.map((t) => ({ col: t.col, row: r, pointId: t.point.id, label: t.label, align }));
  // What feeds it: air at the outside air inlet, hot water to
  // the last heating coil, which is the preheat coil only if it
  // has no other, and chilled or condenser water to the cooling
  // coil.
  const cell = (col: number | undefined) => col === undefined ? undefined : { col, row: row.lane };
  const links = feederLinks(proj, asset, {
    inlet: cell(0),
    heat: cell(coils.heat),
    cool: cell(coils.cool),
  });

  return {
    title: hasReturn ? "Supply and return air" : "Supply air",
    cols: lane.length,
    rows: row.below + 1,
    tiles,
    tags: [
      ...hasReturn ? place(top, row.top, "bottom") : [],
      ...place(band, row.band, "bottom"),
      ...place(below, row.below, "top"),
    ],
    links,
  };
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Return `words` as a list: "Airflow, fan and reheat". */
function sayList(words: readonly string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** Return the point ids of `points` that it has, by slot. */
function slots(points: Record<string, Point | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(points).flatMap(([slot, p]) => p === undefined ? [] : [[slot, p.id]]));
}

/**
 * Return the space `asset` serves, or else the space it is in,
 * or undefined if it has neither.
 */
function servedSpace(proj: Proj, asset: Asset): Space | undefined {
  const fed = proj.spaces().find((s) => s.fedByAssetIds.includes(asset.id));
  return fed ?? (asset.parentSpaceId === undefined ? undefined : proj.space(asset.parentSpaceId));
}

//////////////////////////////////////////////////////////////////////////
// Types
//////////////////////////////////////////////////////////////////////////

/** A tile in the duct, before it is placed. */
interface LaneTile {
  /** Name of the tile. */
  tile: string;

  /** Its tone, if not "supply". */
  tone?: SchematicTone;

  /** The point behind its state, if it is a part. */
  main?: Point;

  /** Whether it is the open end at the outlet. */
  outlet?: boolean;
}

/** A tag, before it is placed in its row. */
interface Tag {
  /** Column it is centred on, perhaps half way between two. */
  col: number;

  /** The point whose value it shows. */
  point: Point;

  /** Caption above its value. */
  label: string;
}

/** An overlay on a duct, before it is placed. */
interface Overlay {
  /** Name of the tile: "probe" or "alarm". */
  tile: string;

  /** Column of its cell. */
  col: number;

  /** Row of its cell, if not the supply duct's. */
  row?: number;

  /** Degrees it is turned, if any: 180 to point up. */
  turn?: 180;

  /** The point it marks. */
  point: Point;
}

/** A part of an air terminal, along its duct. */
interface Part {
  /** Name of its tile. */
  tile: string;

  /** Tone it takes while on. */
  tone: SchematicTone;

  /** Caption of the tag above it: "Damper". */
  label: string;

  /**
   * Its name in the schematic's title, after "Airflow", if it
   * adds one: "reheat".
   */
  title?: string;

  /**
   * Point types for its state and the tag above it, the first
   * the asset has.
   */
  main: readonly string[];

  /** Point types for a sensor tagged below it, if any. */
  below?: readonly string[];

  /** Caption of the tag below it, if it has one. */
  belowLabel?: string;

  /**
   * Whether its sensor's tag goes below the duct after it, half
   * way to the next part, rather than below the part itself.
   */
  belowAfter?: boolean;

  /** Whether it changes the air's temperature, like a coil. */
  warms?: boolean;
}

/** A part of an air handler, along its supply duct. */
interface HandlerPart {
  /** Name of its tile. */
  tile: string;

  /** Tone it takes while on, if it ever takes one. */
  tone?: SchematicTone;

  /** Caption of the tag above it: "Cooling". */
  label: string;

  /**
   * Point types for its state, the first the asset has. A part
   * with none flows while the supply fan runs.
   */
  main?: readonly string[];

  /**
   * Point types for the tag above it, the first the asset has,
   * if not its state's: a fan's speed rather than whether it
   * runs.
   */
  tag?: readonly string[];

  /** Whether it changes the air's temperature, like a coil. */
  warms?: boolean;
}

//////////////////////////////////////////////////////////////////////////
// Tables
//////////////////////////////////////////////////////////////////////////

/** Parts of an air terminal, in the order air reaches them. */
const PARTS: readonly Part[] = [
  { tile: "damper", tone: "supply", label: "Damper", main: ["damper_sensor", "damper_cmd"],
    below: ["discharge_air_flow_sensor"], belowLabel: "Airflow", belowAfter: true },
  { tile: "fan", tone: "supply", label: "Fan", title: "fan", main: ["fan_run_sensor", "fan_run_cmd"] },
  { tile: "coil", tone: "heat", label: "Reheat", title: "reheat",
    main: ["hot_water_valve_sensor", "hot_water_valve_cmd", "reheat_cmd"], warms: true },
];

/** Point types of the air coming in. */
const INLET_TEMP = ["inlet_air_temp_sensor"];

/** Point types of the air going out. */
const DISCHARGE_TEMP = ["discharge_air_temp_sensor"];

/** Point types of the airflow. */
const AIRFLOW = ["discharge_air_flow_sensor"];

/** Point types of an air handler's supply fan running. */
const SUPPLY_FAN = ["discharge_fan_run_sensor", "fan_run_sensor", "discharge_fan_run_cmd", "fan_run_cmd"];

/** Point types of its supply fan's speed. */
const SUPPLY_FAN_SPEED = ["fan_speed_feedback_sensor", "supply_fan_speed_cmd", "discharge_fan_speed_cmd",
  "fan_speed_cmd"];

/** Point types of its return fan running. */
const RETURN_FAN = ["return_fan_run_sensor", "return_fan_run_cmd"];

/** Point types of its return fan's speed. */
const RETURN_FAN_SPEED = ["return_fan_speed_cmd"];

/** Point types of its outside air damper. */
const OUTSIDE_DAMPER = ["outside_damper_sensor", "outside_damper_cmd", "economizing_damper_sensor",
  "economizing_damper_cmd"];

/** Point types of its return air damper, into the mixing box. */
const RETURN_DAMPER = ["return_damper_sensor", "return_damper_cmd", "mixed_damper_sensor", "mixed_damper_cmd"];

/** Point types of its exhaust air damper. */
const EXHAUST_DAMPER = ["exhaust_damper_sensor", "exhaust_damper_cmd"];

/** Point types of the outside air coming in. */
const OUTSIDE_TEMP = ["outside_air_temp_sensor"];

/** Point types of the air after the mixing box. */
const MIXED_TEMP = ["mixed_air_temp_sensor"];

/** Point types of the air coming back from the space. */
const RETURN_TEMP = ["return_air_temp_sensor"];

/** Point types of the supply duct's static pressure. */
const DUCT_STATIC = ["supply_air_pressure_sensor", "discharge_air_pressure_sensor"];

/** Sensors after an air handler's parts, with their tags. */
const DISCHARGE_PROBES: readonly [readonly string[], string][] = [
  [DISCHARGE_TEMP, "Discharge air"],
  [DUCT_STATIC, "Duct static"],
];

/** Parts of an air handler, in the order air reaches them. */
const HANDLER_PARTS: readonly HandlerPart[] = [
  { tile: "filter", label: "Filter", tag: ["filter_pressure_sensor", "supply_air_filter_sensor", "filter_sensor"] },
  { tile: "coil", tone: "heat", label: "Preheat", main: ["preheat_valve_sensor", "preheat_valve_cmd", "preheat_cmd"],
    warms: true },
  { tile: "coil", tone: "cool", label: "Cooling", main: ["chilled_water_valve_sensor", "chilled_water_valve_cmd",
    "cool_cmd", "cool_stage_cmd", "compressor_run_sensor", "compressor_run_cmd"], warms: true },
  { tile: "coil", tone: "heat", label: "Heating", main: ["hot_water_valve_sensor", "hot_water_valve_cmd", "heat_cmd",
    "heat_stage_sensor", "heat_stage_cmd"], warms: true },
  { tile: "fan", tone: "supply", label: "Supply fan", main: [...SUPPLY_FAN, ...SUPPLY_FAN_SPEED],
    tag: SUPPLY_FAN_SPEED },
];

/** Point types of the space's temperature. */
const ZONE_TEMP = ["zone_air_temp_sensor"];

/** Point types of the space's setpoint. */
const ZONE_SP = ["zone_air_temp_setpoint"];

/**
 * Icon of each type of space, before its name, as pages show
 * it; "map-pin" for any other.
 */
const SPACE_ICONS: Readonly<Record<string, string>> = {
  building: "building",
  floor: "stack-2",
  room: "door",
};

/** Width of the `space` tile, in cells. */
const SPACE_COLS = 4;
