// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "../model.ts";
import type { Proj } from "../proj.ts";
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
    tiles.push({
      tile: "space", col: cols, row: row.lane, turn: 0, label: spaceName(proj, asset),
      slots: slots({ main: zoneTemp, sp: zoneSp }),
    });
    cols += SPACE_COLS;
  }

  const tags: PlacedTag[] = [
    ...above.map((t) => ({ col: t.col, row: row.above, pointId: t.point.id, label: t.label, align: "bottom" as const })),
    ...below.map((t) => ({ col: t.col, row: row.below, pointId: t.point.id, label: t.label, align: "top" as const })),
  ];
  return { title: sayList(named), cols, rows: 3, tiles, tags };
}

/** Return `words` as a list: "Airflow, fan and reheat". */
function sayList(words: readonly string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** Return the point ids of `points` that it has, by slot. */
function slots(points: Record<string, Point | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(points).flatMap(([slot, p]) => p === undefined ? [] : [[slot, p.id]]));
}

/**
 * Return the name of the space `asset` serves, or else the space
 * it is in, or undefined if it has neither.
 */
function spaceName(proj: Proj, asset: Asset): string | undefined {
  const fed = proj.spaces().find((s) => s.fedByAssetIds.includes(asset.id));
  return (fed ?? (asset.parentSpaceId === undefined ? undefined : proj.space(asset.parentSpaceId)))?.name;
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

/** An overlay on the duct, before it is placed. */
interface Overlay {
  /** Name of the tile: "probe" or "alarm". */
  tile: string;

  /** Column of its cell. */
  col: number;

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

//////////////////////////////////////////////////////////////////////////
// Tables
//////////////////////////////////////////////////////////////////////////

/** Parts of an air terminal, in the order air reaches them. */
const PARTS: readonly Part[] = [
  { tile: "damper", tone: "supply", label: "Damper", main: ["damper_sensor", "damper_cmd"],
    below: ["discharge_air_flow_sensor"], belowLabel: "Airflow", belowAfter: true },
  { tile: "fan", tone: "run", label: "Fan", title: "fan", main: ["fan_run_sensor", "fan_run_cmd"] },
  { tile: "coil", tone: "heat", label: "Reheat", title: "reheat",
    main: ["hot_water_valve_sensor", "hot_water_valve_cmd", "reheat_cmd"], warms: true },
];

/** Point types of the air coming in. */
const INLET_TEMP = ["inlet_air_temp_sensor"];

/** Point types of the air going out. */
const DISCHARGE_TEMP = ["discharge_air_temp_sensor"];

/** Point types of the airflow. */
const AIRFLOW = ["discharge_air_flow_sensor"];

/** Point types of the space's temperature. */
const ZONE_TEMP = ["zone_air_temp_sensor"];

/** Point types of the space's setpoint. */
const ZONE_SP = ["zone_air_temp_setpoint"];

/** Width of the `space` tile, in cells. */
const SPACE_COLS = 4;
