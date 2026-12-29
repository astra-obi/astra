// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// Tile
//////////////////////////////////////////////////////////////////////////

/**
 * A small drawing that schematics are pieced together from, such
 * as a damper, a fan, or a length of duct. Each tile covers a
 * whole number of grid cells. This is the built form, cleaned up
 * from the tile's SVG file and ready to draw.
 */
export interface Tile {
  /** Name of the tile, from its file name: "damper". */
  name: string;

  /** Width, in cells. */
  cols: number;

  /** Height, in cells. */
  rows: number;

  /**
   * SVG markup for the drawing, in the tile's own coordinates.
   * It only contains shapes, groups, and text. Colours are
   * replaced by classes such as `fill-body`, so CSS can theme
   * them, and role layers are marked with `data-role` and
   * `data-slot`.
   */
  svg: string;

  /** Roles found in the drawing, sorted: "flow", "turn". */
  roles: string[];
}

/** Tiles keyed by name. */
export type TileSet = Record<string, Tile>;

//////////////////////////////////////////////////////////////////////////
// TileSpec
//////////////////////////////////////////////////////////////////////////

/**
 * The rules a tile must follow: its size, where it connects to
 * its neighbours, and which roles it must have. Astra's own
 * tiles are checked against these, and so is any tile an ext
 * provides to replace one of them.
 */
export interface TileSpec {
  /** Name of the tile: "damper". */
  name: string;

  /**
   * Kind of tile. A part, such as a fan, sits in a lane and is
   * never rotated. A connector, such as a duct elbow, sits in a
   * lane and can be rotated to fit. An overlay, such as a
   * sensor, is drawn on top of another tile.
   */
  kind: "part" | "connector" | "overlay";

  /** Width, in cells. */
  cols: number;

  /** Height, in cells. */
  rows: number;

  /** Where it connects to its neighbours, before rotation. */
  ports: TilePort[];

  /** Roles it must have. It may have others too. */
  roles: string[];

  /** Short description for the preview page: "Damper". */
  desc: string;
}

/**
 * A point where a tile connects to the tile next to it. It sits
 * at the middle of one cell's edge, so any two tiles whose ports
 * line up join cleanly.
 */
export interface TilePort {
  /** Side of the tile the port is on. */
  side: "left" | "right" | "top" | "bottom";

  /** Which cell along that side, from 0 at the top or left. */
  at: number;

  /**
   * What flows through it. A port only joins another port of the
   * same kind.
   */
  kind: "duct" | "pipe" | "bus" | "wire";
}

//////////////////////////////////////////////////////////////////////////
// The grid
//////////////////////////////////////////////////////////////////////////

/** Size of one grid cell, in SVG units. */
export const TILE_CELL = 40;

/**
 * Things a layer in a tile can do, with a description of each.
 * A designer gives a layer one of these names to bring it to
 * life. Adding a slot after a dash, such as "val-sp", picks
 * which point the layer shows when a tile has more than one.
 */
export const TILE_ROLES = {
  val:   "text showing a point's value and unit",
  label: "text showing a name, such as the space's",
  spin:  "spins while on, like a fan's rotor",
  flow:  "dashes that move along it while on, like air in a duct",
  turn:  "rotates from 0 to 90° with the value, like a damper blade",
  fill:  "fills from the bottom with the value, like a coil's tint",
  alarm: "only visible while its alarm is on, like a badge",
  if:    "only drawn if its slot has a point, like a setpoint's caption",
} as const;

/**
 * The only colours a tile may use. Each one is swapped for a
 * CSS token when the tile is built, so the same artwork works
 * in light and dark mode. `state` is special: it shows grey
 * while the equipment is off, and a colour while it is on.
 */
export const TILE_SWATCHES = {
  line:    "#2b2f37",
  body:    "#e6e9ee",
  conduit: "#cfd6df",
  label:   "#6b7280",
  bg:      "#ffffff",
  state:   "#5b4bd6",
} as const;

//////////////////////////////////////////////////////////////////////////
// Specs
//////////////////////////////////////////////////////////////////////////

/** Return a duct port on side `side`, at cell `at`. */
const duct = (side: TilePort["side"], at = 0): TilePort => ({ side, at, kind: "duct" });

/** Return a pipe port on side `side`, at cell `at`. */
const pipe = (side: TilePort["side"], at = 0): TilePort => ({ side, at, kind: "pipe" });

/** Return a wire port on side `side`, at cell `at`. */
const wire = (side: TilePort["side"], at = 0): TilePort => ({ side, at, kind: "wire" });

/** Specs for every tile Astra ships. */
export const TILE_SPECS: readonly TileSpec[] = [
  { name: "duct", kind: "connector", cols: 1, rows: 1, ports: [duct("left"), duct("right")], roles: ["flow"],
    desc: "Straight duct" },
  { name: "duct-end", kind: "connector", cols: 1, rows: 1, ports: [duct("right")], roles: [],
    desc: "Open end of a duct" },
  { name: "duct-elbow", kind: "connector", cols: 1, rows: 1, ports: [duct("left"), duct("bottom")], roles: ["flow"],
    desc: "Duct elbow" },
  { name: "duct-tee", kind: "connector", cols: 1, rows: 1, ports: [duct("left"), duct("right"), duct("bottom")],
    roles: ["flow"], desc: "Duct branch" },
  { name: "damper", kind: "part", cols: 1, rows: 1, ports: [duct("left"), duct("right")], roles: ["turn"],
    desc: "Damper with a blade that shows its position" },
  { name: "coil", kind: "part", cols: 1, rows: 1, ports: [duct("left"), duct("right")], roles: ["fill"],
    desc: "Coil, tinted as its valve opens" },
  { name: "fan", kind: "part", cols: 1, rows: 1, ports: [duct("left"), duct("right")], roles: ["spin"],
    desc: "Fan with a rotor that spins while on" },
  { name: "wheel", kind: "part", cols: 1, rows: 4,
    ports: [duct("left"), duct("right"), duct("left", 3), duct("right", 3)], roles: ["spin"],
    desc: "Heat wheel, across outside air below and the building's air above, its rotor turning while on" },
  { name: "filter", kind: "part", cols: 1, rows: 1, ports: [duct("left"), duct("right")], roles: ["flow"],
    desc: "Filter" },
  { name: "mixing-box", kind: "part", cols: 1, rows: 4,
    ports: [duct("left"), duct("right"), duct("left", 3), duct("right", 3)], roles: ["flow", "turn", "if"],
    desc: "Mixing box, where return air comes down through its damper into the supply" },
  { name: "pipe", kind: "connector", cols: 1, rows: 1, ports: [pipe("left"), pipe("right")], roles: ["flow"],
    desc: "Straight pipe" },
  { name: "pipe-elbow", kind: "connector", cols: 1, rows: 1, ports: [pipe("left"), pipe("bottom")], roles: ["flow"],
    desc: "Pipe elbow" },
  { name: "pipe-tee", kind: "connector", cols: 1, rows: 1, ports: [pipe("left"), pipe("right"), pipe("bottom")],
    roles: ["flow"], desc: "Pipe branch, as off a header" },
  { name: "load", kind: "part", cols: 1, rows: 1, ports: [pipe("top"), pipe("bottom")], roles: ["flow"],
    desc: "What a loop serves, as one coil on its way down" },
  { name: "boiler", kind: "part", cols: 3, rows: 1, ports: [pipe("left"), pipe("right")], roles: [],
    desc: "Boiler, its flame lit while it runs" },
  { name: "chiller", kind: "part", cols: 3, rows: 1, ports: [pipe("left"), pipe("right")], roles: [],
    desc: "Chiller, its evaporator lit while it runs" },
  { name: "cooler", kind: "part", cols: 3, rows: 1, ports: [pipe("left"), pipe("right")], roles: ["spin"],
    desc: "Dry cooler or cooling tower, its fans spinning while it runs" },
  { name: "exchanger", kind: "part", cols: 3, rows: 1, ports: [pipe("left"), pipe("right")], roles: [],
    desc: "Heat exchanger, what crosses its plates lit while it runs" },
  { name: "heater", kind: "part", cols: 3, rows: 1, ports: [pipe("left"), pipe("right")], roles: [],
    desc: "Water heater or its tank, the coil in it lit while it runs" },
  { name: "pump", kind: "part", cols: 1, rows: 1, ports: [pipe("left"), pipe("right")], roles: ["spin"],
    desc: "Inline pump, its impeller spinning while it runs" },
  { name: "device", kind: "part", cols: 1, rows: 1, ports: [wire("right")], roles: [],
    desc: "Device, lit while it runs" },
  { name: "wire", kind: "connector", cols: 1, rows: 1, ports: [wire("left"), wire("right")], roles: [],
    desc: "Line from a device to its readings" },
  { name: "lamp", kind: "part", cols: 1, rows: 1, ports: [wire("left"), wire("right")], roles: [],
    desc: "Lamp, lit while its point is on" },
  { name: "gauge", kind: "part", cols: 1, rows: 1, ports: [wire("left"), wire("right")], roles: ["fill"],
    desc: "Gauge, filled to its percent" },
  { name: "reading", kind: "part", cols: 1, rows: 1, ports: [wire("left"), wire("right")], roles: [],
    desc: "Reading, such as a temperature" },
  { name: "space", kind: "overlay", cols: 4, rows: 1, ports: [], roles: ["label", "val"],
    desc: "Space name, temperature and setpoint" },
  { name: "loads", kind: "overlay", cols: 4, rows: 1, ports: [], roles: ["label"],
    desc: "How many things a loop or duct serves" },
  { name: "probe", kind: "overlay", cols: 1, rows: 1, ports: [], roles: [],
    desc: "Sensor on a duct or pipe, above its value" },
  { name: "alarm", kind: "overlay", cols: 1, rows: 1, ports: [], roles: ["alarm"],
    desc: "Alarm badge" },
];
