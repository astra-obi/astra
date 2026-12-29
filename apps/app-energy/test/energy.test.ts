// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset, SourceMapPoint } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import {
  addDays, changeOf, dateOf, flatten, formatAmount, isMeter, meterPath, meterPoints, meterTree, peakOf, unmetered,
  usedOver, valsOn,
} from "../src/client/energy.ts";

//////////////////////////////////////////////////////////////////////////
// Fixtures
//////////////////////////////////////////////////////////////////////////

/** Return asset `id` of type `type`, fed by `fedBy`, with source `s.{id}`. */
function asset(id: string, name: string, type: string, fedBy: string[] = []): Asset {
  return {
    id, name, type,
    parentZoneIds: [], parentSystemIds: [], fedByAssetIds: fedBy, fedBySystemIds: [], sourceIds: [`s.${id}`], props: {},
  };
}

/** Return map point `id` of type `type`. */
function point(id: number, type: string, unit?: string): SourceMapPoint {
  return { id, name: type, type, addr: `av.${id}`, kind: "num", unit, writable: false, props: {} };
}

/**
 * A building with a main meter feeding two submeters, a BTU
 * meter on its own, and an AHU fed by the main meter.
 */
function proj(): Proj {
  const assets = [
    asset("main", "Main Meter", "elec.meter"),
    asset("hvac", "HVAC Submeter", "elec.meter", ["main"]),
    asset("light", "Lighting Submeter", "elec.meter", ["main"]),
    asset("btu", "CHW BTU Meter", "mech.btu_meter"),
    asset("ahu", "AHU-1", "mech.ahu", ["main"]),
  ];
  return new Proj({
    meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [],
    spaces: [], systems: [],
    assets,
    sources: assets.map((a) => ({
      id: `s.${a.id}`, name: a.name, type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: "sm.1",
    })),
    sourceMaps: [{
      id: "sm.1",
      name: "Meter",
      points: [
        point(1, "elec_reactive_power_sensor", "kVAR"),
        point(2, "elec_energy_sensor", "kWh"),
        point(3, "elec_power_sensor", "kW"),
      ],
    }],
  });
}

//////////////////////////////////////////////////////////////////////////
// Tests
//////////////////////////////////////////////////////////////////////////

describe("meters", () => {
  test("a meter is an asset of one of Novant's meter types", () => {
    const p = proj();
    assert.equal(isMeter(p.asset("main")!), true);
    assert.equal(isMeter(p.asset("btu")!), true);
    assert.equal(isMeter(p.asset("ahu")!), false);
  });

  test("submeters sit under the meter feeding them, each level by name", () => {
    const tree = meterTree(proj());
    assert.deepEqual(
      tree.map((n) => [n.asset.name, n.children.map((c) => c.asset.name)]),
      [
        ["CHW BTU Meter", []],
        ["Main Meter", ["HVAC Submeter", "Lighting Submeter"]],
      ],
    );
    assert.equal(flatten(tree).length, 4);
  });

  test("meters feeding each other in a loop don't repeat forever", () => {
    const loop = new Proj({
      ...proj().toJSON(),
      systems: [],
      assets: [asset("a", "A", "elec.meter", ["b"]), asset("b", "B", "elec.meter", ["a"])],
    });
    assert.deepEqual(meterTree(loop), []);
  });

  test("a meter's path runs from the top down to it", () => {
    const tree = meterTree(proj());
    assert.deepEqual(meterPath(tree, "light").map((n) => n.asset.id), ["main", "light"]);
    assert.deepEqual(meterPath(tree, "ahu"), []);
  });

  test("a meter's demand and running total are found by point type", () => {
    const p = proj();
    const { demand, total } = meterPoints(p, p.asset("main")!);
    assert.equal(demand?.id, "s.main.3");
    assert.equal(total?.id, "s.main.2");
  });
});

describe("readings", () => {
  test("what was used is the last of a running total less the first", () => {
    assert.equal(usedOver([null, 100, 140, null, 175]), 75);
    assert.equal(usedOver([null]), null);
    assert.equal(usedOver([500, 20]), 0);
  });

  test("the peak is the highest value, gaps skipped", () => {
    assert.equal(peakOf([3, null, 9, 4]), 9);
    assert.equal(peakOf([]), null);
  });

  test("what isn't submetered is what's left after the submeters", () => {
    assert.equal(unmetered(100, [30, 50]), 20);
    assert.equal(unmetered(100, [70, 50]), 0);
    assert.equal(unmetered(100, []), null);
    assert.equal(unmetered(100, [30, null]), null);
  });

  test("samples are picked out by their date in the project's time zone", () => {
    const tz = "New_York";
    const ts = [Date.UTC(2026, 11, 21, 4), Date.UTC(2026, 11, 21, 6), Date.UTC(2026, 11, 21, 18)];
    assert.equal(dateOf(ts[0], tz), "2026-12-20");
    assert.deepEqual(valsOn(ts, [1, 2, 3], "2026-12-21", tz), [2, 3]);
    assert.deepEqual(valsOn(ts, [1, 2, 3], "2026-12-21", tz, ts[1]), [2]);
    assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  });

  test("a change against yesterday is a whole percent, unknown against nothing", () => {
    assert.equal(changeOf(112, 100), 12);
    assert.equal(changeOf(95, 100), -5);
    assert.equal(changeOf(10, 0), null);
    assert.equal(changeOf(null, 100), null);
  });

  test("an amount shows its unit, and a dash when not known", () => {
    assert.equal(formatAmount(1234.4, "kWh"), (1234).toLocaleString() + " kWh");
    assert.equal(formatAmount(null, "kWh"), "–");
  });
});
