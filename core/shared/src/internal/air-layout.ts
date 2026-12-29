// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point, Space } from "../model.ts";
import type { Proj } from "../proj.ts";
import { type DerivedSystem, Systems } from "../systems.ts";
import { byName, feederLinks } from "./feeds.ts";
import { alarmPoints, isAlarm, pickPoint } from "./pick-point.ts";
import type { PlacedLink, PlacedTag, PlacedTile, Schematic, SchematicTone } from "./schematic.ts";
import { sayLoads } from "./water-layout.ts";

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
    below.push({ col: 1, point: inlet, label: "Inlet Air" });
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
    below.push({ col: probeCol, point: discharge, label: "Discharge Air" });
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
  const links = systemLinks(proj, feederLinks(proj, asset, {
    inlet: { col: 0, row: row.lane },
    ...coil === undefined ? {} : { heat: { col: coil, row: row.lane } },
  }));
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
 * not a space, so what hangs under it in its system is named
 * past the outlet instead.
 *
 * Outside air that comes through a group of fans and heat
 * wheels, as `outsideAirLayout` draws it, is a link to the
 * group at its inlet, named for it. The air coming in then
 * takes the temperature it leaves the group at, past its heat
 * wheel, if it says, rather than the handler's own outside air
 * temperature, which is outdoors, not in its duct.
 *
 * An air handler with a return fan, return air temperature, or
 * return or exhaust damper has a return duct too, above the
 * supply, which runs right to left: in from the space, through
 * the return fan, to the mixing box, and out past the exhaust
 * damper. The mixing box joins the two, with the return damper
 * between them. If its return air comes from a return main, as
 * `Systems.returnAirTo` says, and it has no exhaust damper, what
 * it doesn't take goes on along the main, to what else the main
 * feeds that isn't an air handler, such as a heat wheel's other
 * side. Its return duct's outlet is a link to that, the first
 * by name, or to the outside air, if that is in it. The main
 * itself isn't drawn, as it is only there to say where the air
 * goes.
 *
 * Every part and probe on the supply duct has a length of duct
 * between it and the next. Supply parts are tagged above the
 * supply duct, and its sensors below it. Return parts and
 * sensors are tagged above the return duct, so its probes are
 * turned to point up. Tags in a row are at least three cells
 * apart, so their text has room, but two parts with short
 * captions, such as Cooling and Heating, are as near as their
 * tags allow, and so is the duct static to the discharge air.
 * The mixed air probe is under the mixing box's riser, where
 * the two streams meet. The return damper, in the riser, is
 * tagged beside it, in the row between the ducts, which holds
 * nothing else.
 */
export function handlerLayout(proj: Proj, asset: Asset, points: readonly Point[]): Schematic {
  const pick = (types: readonly string[]) => pickPoint(points, types);
  const lane: LaneTile[] = [];
  const band: Tag[] = [];
  const below: Tag[] = [];
  const top: Tag[] = [];
  const beside: Tag[] = [];
  const overlays: Overlay[] = [];

  const supplyFan = pick(SUPPLY_FAN) ?? pick(SUPPLY_FAN_SPEED);
  const returnFan = pick(RETURN_FAN) ?? pick(RETURN_FAN_SPEED);
  const outsideDamper = pick(OUTSIDE_DAMPER);
  const returnDamper = pick(RETURN_DAMPER);
  const exhaustDamper = pick(EXHAUST_DAMPER);
  const outside = leavingAir(proj, Systems.of(proj).outsideAirTo(asset)) ?? pick(OUTSIDE_TEMP);
  const mixed = pick(MIXED_TEMP);
  const ret = pick(RETURN_TEMP);
  const discharge = pick(DISCHARGE_TEMP);
  const hasReturn = [returnFan, returnDamper, exhaustDamper, ret].some((p) => p !== undefined);
  const onward = exhaustDamper === undefined ? returnOnward(proj, asset) : undefined;
  // With a return duct, the supply duct's tags sit in the lower
  // of two rows between the ducts, so they have room to breathe.
  const row = hasReturn ? { top: 0, ret: 1, band: 3, lane: 4, below: 5 } : { top: 0, ret: 0, band: 0, lane: 1, below: 2 };

  // Badge column `col` of row `r` if it has an alarm on `types`.
  const alarm = (col: number, types: readonly string[], r = row.lane) => {
    const found = alarmPoints(points, types)[0];
    if (found !== undefined) overlays.push({ tile: "alarm", col, row: r, point: found });
  };

  // Every part and probe on the supply duct has a length of
  // duct between it and the next, so none crowds another: the
  // next goes at least two cells past the last, whose column is
  // `last`. Parts bring the duct after them, and a probe sits on
  // its own.
  let last = 0;
  const next = (col = 0) => Math.max(col, lane.length, last + 2);
  const fill = (col: number) => {
    while (lane.length < col) lane.push({ tile: "duct" });
  };

  // Probe the supply duct at column `col` for `point`, or else
  // the first of `types` it has, tagged below it as `label`.
  const probe = (col: number, types: readonly string[], label: string, point = pick(types)) => {
    if (point === undefined) return;
    fill(col + 1);
    last = col;
    overlays.push({ tile: "probe", col, point });
    below.push({ col, point, label });
    alarm(col, types);
  };

  // Outside air in, past its probe, then the outside damper. Its
  // column holds the exhaust damper on the return duct, so there
  // is one if either damper is.
  lane.push({ tile: "duct-end" });
  probe(1, OUTSIDE_TEMP, "Outside Air", outside);
  fill(2);
  let damperCol: number | undefined;
  if (outsideDamper !== undefined || (hasReturn && exhaustDamper !== undefined)) {
    damperCol = next();
    fill(damperCol);
    last = damperCol;
    const damper = outsideDamper === undefined ? { tile: "duct" }
      : { tile: "damper", tone: "outside" as const, main: outsideDamper };
    lane.push(damper, { tile: "duct" });
    if (outsideDamper !== undefined) {
      band.push({ col: damperCol, point: outsideDamper, label: "Outside Damper", cells: TAG_CELLS });
    }
    alarm(damperCol, OUTSIDE_DAMPER);
  }

  // The mixing box, with the mixed air probe on the supply duct
  // under its riser, where the two streams meet. A coil first,
  // whose water's link hangs below it, goes three cells past the
  // probe, so the link doesn't crowd the probe's tag. The return
  // damper is in the box's riser, between the ducts, in the row
  // above the supply duct's tags, and is tagged beside it there,
  // so its tag crowds nothing.
  let mix: number | undefined;
  let firstCol = 0;
  if (hasReturn) {
    mix = next();
    fill(mix);
    last = mix;
    const first = HANDLER_PARTS.find((part) => [...part.main ?? [], ...part.tag ?? []].some((t) => pick([t])));
    lane.push({ tile: "mixing-box" });
    probe(mix, MIXED_TEMP, "Mixed Air");
    if (mixed !== undefined && first?.tile === "coil") firstCol = last + 3;
    if (returnDamper !== undefined) beside.push({ col: mix + 1, point: returnDamper, label: "Return Damper" });
  }

  // Each part it has a point for, with a length of duct on each
  // side, as for a VAV. The next part is as far on as their two
  // tags need between them, but at least two cells, so a length
  // of duct comes between. A part with no state of its own, like
  // a filter, flows while the supply fan runs.
  let warmed: number | undefined;
  const coils: { heat?: number; cool?: number } = {};
  let prev: { col: number; cells: number } | undefined;
  for (const part of HANDLER_PARTS) {
    const own = part.main === undefined ? undefined : pick(part.main);
    const tagged = (part.tag === undefined ? undefined : pick(part.tag)) ?? own;
    if (tagged === undefined) continue;
    const cells = part.tagCells ?? TAG_CELLS;
    const col = next(prev === undefined ? firstCol : prev.col + Math.ceil((prev.cells + cells) / 2));
    prev = { col, cells };
    last = col;
    if (part.warms) warmed ??= col;
    if (part.tile === "coil") coils[part.tone === "cool" ? "cool" : "heat"] = col;
    fill(col);
    lane.push({ tile: part.tile, tone: part.tone, main: part.main === undefined ? supplyFan : own }, { tile: "duct" });
    band.push({ col, point: tagged, label: part.label, cells });
    alarm(col, [...part.main ?? [], ...part.tag ?? []]);
  }

  // The discharge sensors past the last part, the first three
  // cells from the last tag below, and the next just two past
  // it, as their captions are short. Then room on the return
  // duct for its fan and probe past the mixing box, and the
  // outlet.
  let discharging = false;
  for (const [types, label] of DISCHARGE_PROBES) {
    if (pick(types) === undefined) continue;
    probe(discharging ? next() : next((below.at(-1)?.col ?? -3) + 3), types, label);
    discharging = true;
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
      top.push({ col: fanCol, point: pick(RETURN_FAN_SPEED) ?? returnFan!, label: "Return Fan" });
      alarm(fanCol, [...RETURN_FAN, ...RETURN_FAN_SPEED], row.ret);
    }
    if (damperCol !== undefined && exhaustDamper !== undefined) {
      top.push({ col: damperCol, point: exhaustDamper, label: "Exhaust Damper" });
      alarm(damperCol, EXHAUST_DAMPER, row.ret);
    }
    if (ret !== undefined) {
      overlays.push({ tile: "probe", col: outlet - 1, row: row.ret, turn: 180, point: ret });
      top.push({ col: outlet - 1, point: ret, label: "Return Air" });
      alarm(outlet - 1, RETURN_TEMP, row.ret);
    }
  }
  for (const o of overlays) {
    tiles.push({ tile: o.tile, col: o.col, row: o.row ?? row.lane, turn: o.turn ?? 0, slots: { main: o.point.id } });
  }

  const place = (tags: Tag[], r: number, align: PlacedTag["align"]) =>
    tags.map((t) => ({ col: t.col, row: r, pointId: t.point.id, label: t.label, align,
      ...t.cells === undefined ? {} : { cells: t.cells } }));
  // What feeds it: air at the outside air inlet, hot water to
  // the last heating coil, which is the preheat coil only if it
  // has no other, and chilled or condenser water to the cooling
  // coil. Then where the return air goes on to, at the return
  // duct's outlet.
  const cell = (col: number | undefined) => col === undefined ? undefined : { col, row: row.lane };
  const links = systemLinks(proj, [
    ...feederLinks(proj, asset, {
      inlet: cell(0),
      heat: cell(coils.heat),
      cool: cell(coils.cool),
    }),
    ...mix === undefined || onward === undefined ? [] : [{
      assetId: onward.id, label: onward.name, feeds: "air" as const, col: 0, row: row.ret, labelCol: 0,
      pointIds: [],
    }],
  ]);

  // What it serves, such as its VAVs, just past the outlet.
  let cols = lane.length;
  const serves = served(proj, asset);
  if (serves.length > 0) {
    tiles.push({ tile: "loads", col: cols, row: row.lane, turn: 0, label: sayLoads(serves),
      assetIds: serves.map((a) => a.id), slots: {} });
    cols += LOADS_COLS;
  }

  return {
    title: hasReturn ? "Supply and return air" : "Supply air",
    cols,
    rows: row.below + 1,
    tiles,
    tags: [
      ...hasReturn ? place(top, row.top, "bottom") : [],
      ...place(band, row.band, "bottom"),
      ...place(beside, row.ret + 1, "left"),
      ...place(below, row.below, "top"),
    ],
    links,
  };
}

//////////////////////////////////////////////////////////////////////////
// outsideAirLayout
//////////////////////////////////////////////////////////////////////////

/**
 * Return the schematic of outside air `system`, with every asset
 * in it a link, as for the system's own page.
 *
 * Its supply duct runs left to right: outside air in, past the
 * outdoor temperature, then through each asset the air goes
 * through on its way to the air handlers, such as a heat wheel
 * and the outside air fan that pulls air through it. Each is
 * named above it, a link to its page, with its speed. Then a
 * header, with a branch down to each air handler it serves,
 * which ends in the handler's name, a link to its page, with
 * how open its outside damper is. With more than
 * `MAX_BRANCHES`, the duct ends instead, beside a tile naming
 * what it serves, from which a page can list it all.
 *
 * A heat wheel spans two ducts. Above the supply, the building's
 * air comes in from the right, through the wheel's other side,
 * then through what the wheel feeds that doesn't bring outside
 * air, such as a relief fan, flipped to face the way the air
 * goes, and out to the left. Its temperature is tagged above it
 * as it comes in and goes out, and the outside air's below the
 * supply as it leaves the wheel, so a page shows what the wheel
 * does to each.
 *
 * Ducts in the system aren't drawn, as each is only there to say
 * where the air goes, though the air is followed through them.
 *
 * Each duct flows while any fan along it runs, or with none,
 * while the supply does, which with no fan flows while any
 * handler's supply fan runs. The outdoor temperature is its
 * assets', or else the first handler's that has one.
 */
export function outsideAirLayout(proj: Proj, system: DerivedSystem): Schematic {
  const pointsOf = (a: Asset) => a.sourceIds.flatMap((id) => proj.points(id));
  const first = system.serves[0];
  const chain = first === undefined ? system.assets : Systems.of(proj).outsideAirTo(first);
  const on = new Set(chain.map((a) => a.id));
  const wheel = chain.find((a) => OUTSIDE_PARTS[a.type]?.tile === "wheel");

  // What takes the building's air out through the wheel: what
  // it feeds that isn't on the way to the handlers, and on.
  const away: Asset[] = [];
  for (let up = wheel; up !== undefined;) {
    const from: Asset = up;
    up = system.assets.find((a) => !on.has(a.id) && !away.includes(a) && a.fedByAssetIds.includes(from.id));
    if (up !== undefined) away.push(up);
  }
  const relief = away.filter(drawn);

  const runOf = (a: Asset) => {
    const part = OUTSIDE_PARTS[a.type];
    return part === undefined ? undefined : pickPoint(pointsOf(a), part.run);
  };
  const fanRuns = (assets: readonly Asset[]) =>
    assets.flatMap((a) => OUTSIDE_PARTS[a.type]?.tile === "fan" ? runOf(a)?.id ?? [] : []);
  const handlerRuns = system.serves.flatMap((h) => pickPoint(pointsOf(h), SUPPLY_FAN)?.id ?? []);
  const supplyRuns = fanRuns(chain).length > 0 ? fanRuns(chain) : handlerRuns;
  const reliefRuns = fanRuns(relief).length > 0 ? fanRuns(relief) : supplyRuns;
  const outside = pickPoint(chain.flatMap(pointsOf), OUTSIDE_TEMP)
    ?? system.serves.map((h) => pickPoint(pointsOf(h), OUTSIDE_TEMP)).find((p) => p !== undefined);
  const wheelPoints = wheel === undefined ? [] : pointsOf(wheel);
  const leaving = leavingAir(proj, chain);
  const ret = pickPoint(wheelPoints, RETURN_TEMP);
  const exhaust = pickPoint(wheelPoints, EXHAUST_TEMP);
  const row = wheel === undefined ? { top: 0, relief: 0, band: 0, lane: 1, below: 2 }
    : { top: 0, relief: 1, band: 3, lane: 4, below: 5 };
  const tiles: PlacedTile[] = [];
  const tags: PlacedTag[] = [];

  // The wheel's column, once placed: the supply takes the
  // outdoor temperature before it and the temperature it leaves
  // the wheel at past it, and the building's air the return
  // temperature before it and the exhaust past it.
  let at: number | undefined;
  const airAt = (col: number, r: number) => r !== row.relief || wheel === undefined
    ? at === undefined || col < at ? outside : leaving
    : col > at! ? ret : exhaust;

  // A length of duct, or a fitting, at `col`, `r`, flowing while
  // `runs` say. On the building's air, it runs against how it is
  // drawn, unless turned to face the other way.
  const duct = (tile: string, col: number, r = row.lane, turn: PlacedTile["turn"] = 0, reverse = false) => {
    const lane = r !== row.relief || wheel === undefined;
    tiles.push({
      tile, col, row: r, turn, tone: lane ? "outside" : at === undefined || col < at ? "exhaust" : "return",
      ...reverse ? { reverse } : {}, runs: lane ? supplyRuns : reliefRuns, slots: slots({ air: airAt(col, r) }),
    });
  };

  // Asset `a` at `col`, `r`, as its part, named above `tagRow`
  // as a link, with its alarm; flipped on the building's air.
  const part = (a: Asset, col: number, r: number, tagRow: number) => {
    const p = OUTSIDE_PARTS[a.type];
    const points = pointsOf(a);
    const run = runOf(a);
    const shown = p === undefined || p.tile === "wheel" ? undefined : pickPoint(points, p.tag);
    const flip = r === row.relief && wheel !== undefined;
    if (run === undefined && p?.tile !== "wheel") {
      duct(p?.tile ?? "duct", col, r);
    } else {
      tiles.push({ tile: p!.tile, col, row: r, turn: 0, tone: flip && p!.tile !== "wheel" ? "exhaust" : "outside",
        ...flip && p!.tile === "fan" ? { flip } : {},
        slots: slots({ main: run, air: p!.tile === "wheel" ? undefined : airAt(col, r) }) });
    }
    const alarm = points.find(isAlarm);
    if (alarm !== undefined) tiles.push({ tile: "alarm", col, row: r, turn: 0, slots: { main: alarm.id } });
    tags.push({ col, row: tagRow, label: a.name, assetId: a.id, align: "bottom",
      ...shown === undefined ? {} : { pointId: shown.id } });
  };

  // A probe at `col`, `r` for `point`, tagged as `label`: below
  // the supply, or above the building's air, pointing up to it.
  const probe = (point: Point | undefined, col: number, r: number, label: string) => {
    if (point === undefined) return;
    const up = r === row.relief;
    tiles.push({ tile: "probe", col, row: r, turn: up ? 180 : 0, slots: { main: point.id } });
    tags.push({ col, row: up ? row.top : row.below, pointId: point.id, label, align: up ? "bottom" : "top" });
  };

  // Outside air in, past the outdoor temperature, then each
  // asset before the wheel with a length of duct on each side,
  // so their tags sit three cells apart.
  duct("duct-end", 0);
  duct("duct", 1);
  probe(outside, 1, row.lane, "Outside Air");
  const before = (wheel === undefined ? chain : chain.slice(0, chain.indexOf(wheel))).filter(drawn);
  const after = (wheel === undefined ? [] : chain.slice(chain.indexOf(wheel) + 1)).filter(drawn);
  let next = 2;
  for (const a of before) {
    duct("duct", next);
    part(a, next + 1, row.lane, row.band);
    duct("duct", next + 2);
    next += 3;
  }

  // The wheel, far enough along for what the building's air
  // goes through after it, each three cells from the next, the
  // last three from the exhaust temperature's tag. Then the
  // building's air: in from the right past its return
  // temperature, and out to the left past its exhaust
  // temperature.
  if (wheel !== undefined) {
    const col = Math.max(next, 4 + 3 * relief.length);
    for (; next < col; next++) duct("duct", next);
    at = col;
    part(wheel, col, row.relief, row.top);
    duct("duct-end", 0, row.relief, 0, true);
    for (let c = 1; c < col; c++) {
      const i = (col - c) / 3 - 1;
      if (Number.isInteger(i) && i < relief.length) part(relief[i], c, row.relief, row.top);
      else duct("duct", c, row.relief, 0, true);
    }
    probe(exhaust, 1, row.relief, "Exhaust Air");
    for (let c = col + 1; c <= col + 3; c++) duct("duct", c, row.relief, 0, true);
    duct("duct-end", col + 4, row.relief, 180);
    probe(ret, col + 3, row.relief, "Return Air");
    duct("duct", col + 1);
    probe(leaving, col + 1, row.lane, "Discharge Air");
    next = col + 2;
  }
  for (const a of after) {
    duct("duct", next);
    part(a, next + 1, row.lane, row.band);
    duct("duct", next + 2);
    next += 3;
  }

  // A header, then a branch down from it to each air handler,
  // or with too many, an outlet beside a tile naming them.
  duct("duct", next);
  const start = next + 1;
  const n = system.serves.length;
  const width = (cols: number) => Math.max(cols, at === undefined ? 0 : at + 5);
  if (n === 0 || n > MAX_BRANCHES) {
    duct("duct-end", start, row.lane, 180, true);
    if (n > 0) {
      tiles.push({ tile: "loads", col: start + 1, row: row.lane, turn: 0, label: sayLoads(system.serves),
        assetIds: system.serves.map((h) => h.id), slots: {} });
    }
    return { title: system.name, cols: width(start + 1 + (n > 0 ? LOADS_COLS : 0)), rows: row.below + 1, tiles,
      tags, links: [] };
  }
  const last = start + (n - 1) * BRANCH_GAP;
  for (let col = start; col <= last; col++) {
    const branch = (col - start) % BRANCH_GAP === 0;
    duct(col === last ? "duct-elbow" : branch ? "duct-tee" : "duct", col);
  }
  system.serves.forEach((h, i) => {
    const col = start + i * BRANCH_GAP;
    const damper = pickPoint(pointsOf(h), OUTSIDE_DAMPER);
    duct("duct", col, row.below, 90);
    duct("duct-end", col, row.below + 1, 270, true);
    tags.push({ col, row: row.below + 2, label: h.name, assetId: h.id, align: "top",
      ...damper === undefined ? {} : { pointId: damper.id } });
  });
  return { title: system.name, cols: width(last + 2), rows: row.below + 3, tiles, tags, links: [] };
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return the point of the temperature the air leaves `chain` at,
 * the assets of outside air in the order it goes through them:
 * that of the last that changes it, such as a heat wheel;
 * undefined if none does, or the last has no such point.
 */
function leavingAir(proj: Proj, chain: readonly Asset[]): Point | undefined {
  const last = chain.findLast((a) => OUTSIDE_PARTS[a.type]?.warms);
  return last === undefined ? undefined
    : pickPoint(last.sourceIds.flatMap((id) => proj.points(id)), OUTSIDE_PARTS[last.type].tag);
}

/**
 * Return true if asset `a` is drawn among outside air: anything
 * but a duct, which is only there to say where the air goes.
 */
function drawn(a: Asset): boolean {
  return a.type !== "mech.duct";
}

/**
 * Return what the return main feeding air handler `asset` goes
 * on to, past it: the first by name of what else the main feeds
 * that isn't an air handler, such as a heat wheel; undefined if
 * no return main feeds it, or the main feeds only air handlers.
 */
function returnOnward(proj: Proj, asset: Asset): Asset | undefined {
  const systems = Systems.of(proj);
  const main = systems.returnAirTo(asset);
  if (main === undefined) return undefined;
  return proj.assets().toArray().filter((a) => a.fedByAssetIds.includes(main.id) && systems.systemOf(a)?.head?.id !== a.id)
    .sort(byName)[0];
}

/**
 * Return `links` with each link to outside air named for its
 * system, as it goes to the system's page.
 */
function systemLinks(proj: Proj, links: PlacedLink[]): PlacedLink[] {
  const systems = Systems.of(proj);
  return links.map((l) => {
    const to = l.feeds === "air" && l.assetId !== undefined ? proj.asset(l.assetId) : undefined;
    const system = to === undefined ? undefined : systems.systemOf(to);
    return system === undefined || system.head !== undefined ? l : { ...l, label: system.name };
  });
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
 * Return what hangs under `asset` in its system, as
 * `Systems.parent` says, by name: an air handler's terminal
 * units.
 */
function served(proj: Proj, asset: Asset): Asset[] {
  const systems = Systems.of(proj);
  return proj.assets().toArray().filter((a) => systems.parent(a)?.id === asset.id).sort(byName);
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

  /** Cells its text is given, centred on it, if any are kept. */
  cells?: number;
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

/** An asset of outside air, as a part of its duct. */
interface OutsidePart {
  /** Name of its tile. */
  tile: string;

  /** Point types for its state, the first the asset has. */
  run: readonly string[];

  /**
   * Point types for the tag above it, the first the asset has.
   */
  tag: readonly string[];

  /**
   * Whether it changes the air's temperature, as a heat wheel
   * does, so the air past it takes the temperature its tag
   * shows.
   */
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
   * Cells its tag needs, centred on it, if not `TAG_CELLS`: 2
   * for a short caption, such as "Cooling".
   */
  tagCells?: number;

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

/** Point types of the air going out of the building. */
const EXHAUST_TEMP = ["exhaust_air_temp_sensor"];

/** Point types of the supply duct's static pressure. */
const DUCT_STATIC = ["supply_air_pressure_sensor", "discharge_air_pressure_sensor"];

/** Sensors after an air handler's parts, with their tags. */
const DISCHARGE_PROBES: readonly [readonly string[], string][] = [
  [DISCHARGE_TEMP, "Discharge Air"],
  [DUCT_STATIC, "Duct Static"],
];

/**
 * Cells a tag needs, centred on its part, unless the part says:
 * enough for the longest caption, such as "Outside Damper", at
 * the smallest a schematic is drawn.
 */
const TAG_CELLS = 3;

/** Parts of an air handler, in the order air reaches them. */
const HANDLER_PARTS: readonly HandlerPart[] = [
  { tile: "filter", label: "Filter", tagCells: 2, tag: ["filter_pressure_sensor", "supply_air_filter_sensor", "filter_sensor"] },
  { tile: "coil", tone: "heat", label: "Preheat", tagCells: 2, main: ["preheat_valve_sensor", "preheat_valve_cmd", "preheat_cmd"],
    warms: true },
  { tile: "coil", tone: "cool", label: "Cooling", tagCells: 2, main: ["chilled_water_valve_sensor", "chilled_water_valve_cmd",
    "cool_cmd", "cool_stage_cmd", "compressor_run_sensor", "compressor_run_cmd"], warms: true },
  { tile: "coil", tone: "heat", label: "Heating", tagCells: 2, main: ["hot_water_valve_sensor", "hot_water_valve_cmd", "heat_cmd",
    "heat_stage_sensor", "heat_stage_cmd"], warms: true },
  { tile: "fan", tone: "supply", label: "Supply Fan", tagCells: 2, main: [...SUPPLY_FAN, ...SUPPLY_FAN_SPEED],
    tag: SUPPLY_FAN_SPEED },
];

/**
 * A heat wheel, or an ERV or HRV, as a part of the duct of
 * outside air. Its tag's types are those of the temperature of
 * the outside air leaving it, which a page shows on the duct
 * past it.
 */
const WHEEL: OutsidePart = {
  tile: "wheel",
  run: ["heat_wheel_run_sensor", "heat_wheel_run_cmd", "run_sensor", "run_cmd", "enable_sensor", "enable_cmd"],
  tag: ["discharge_air_temp_sensor", "supply_air_temp_sensor"],
  warms: true,
};

/**
 * Each type of asset of outside air, as a part of its duct; any
 * other is a length of duct, named.
 */
const OUTSIDE_PARTS: Readonly<Record<string, OutsidePart>> = {
  "mech.fan": { tile: "fan", run: [...SUPPLY_FAN, ...SUPPLY_FAN_SPEED],
    tag: [...SUPPLY_FAN_SPEED, "outside_air_flow_sensor", "discharge_air_flow_sensor"] },
  "mech.heat_wheel": WHEEL,
  "mech.erv": WHEEL,
  "mech.hrv": WHEEL,
  "mech.damper": { tile: "damper", run: ["damper_sensor", "damper_cmd"], tag: ["damper_sensor", "damper_cmd"] },
  "mech.filter": { tile: "filter", run: [], tag: ["filter_pressure_sensor", "filter_sensor"] },
};

/**
 * Most air handlers outside air branches to; with more, its
 * duct ends beside a tile naming them.
 */
const MAX_BRANCHES = 4;

/** Columns between the branches to air handlers. */
const BRANCH_GAP = 3;

/** Width of the `loads` tile, in cells. */
const LOADS_COLS = 4;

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
