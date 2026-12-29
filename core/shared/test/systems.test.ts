// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Proj } from "../src/proj.ts";
import { Systems } from "../src/systems.ts";

/**
 * An asset of a test project: id, name, type, what feeds it, and
 * its props.
 */
type Spec = [id: string, name: string, type: string, fedBy?: string[], props?: Record<string, string>];

/** Return a project of `specs`, with no points. */
function proj(specs: Spec[]): Proj {
  return new Proj({
    meta: { id: 1, name: "Test", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [],
    spaces: [],
    assets: specs.map(([id, name, type, fedBy = [], props = {}]) => ({ id, name, type, parentZoneIds: [],
      fedByAssetIds: fedBy, sourceIds: [], props })),
    sources: [],
    sourceMaps: [],
  });
}

/**
 * A building as STM is modelled: a heat wheel feeding an outside
 * air fan, which feeds two AHUs, and a relief fan, each pulling
 * air through it; a return main feeding both AHUs and the
 * wheel's other side; a heat pump fed condenser water; and two
 * plants, one serving a unit heater.
 */
const STM: Spec[] = [
  ["a.1", "OAF-1", "mech.fan", ["a.2"]],
  ["a.2", "ERW-1", "mech.heat_wheel", ["a.16"]],
  ["a.3", "AC-1", "mech.ahu", ["a.8", "a.9", "a.16", "a.1"]],
  ["a.4", "VAV-1-01", "mech.vav", ["a.11", "a.3"]],
  ["a.5", "WSHP-1", "mech.hp", ["a.8"]],
  ["a.6", "VAV-3-01", "mech.vav", ["a.5"]],
  ["a.7", "DC-1", "mech.dry_cooler"],
  ["a.8", "CWP-1", "mech.pump", ["a.7"]],
  ["a.9", "CWP-2", "mech.pump", ["a.7"]],
  ["a.10", "HWB-1", "mech.boiler"],
  ["a.11", "HWP-1", "mech.pump", ["a.10"]],
  ["a.12", "HWP-2", "mech.pump", ["a.10"]],
  ["a.13", "CUH-1", "mech.unit_heater", ["a.11"]],
  ["a.14", "AC-2", "mech.ahu", ["a.16", "a.1"]],
  ["a.15", "EF-1", "mech.fan", ["a.2"], { air_stream: "relief" }],
  ["a.16", "RA-1", "mech.duct", [], { air_stream: "return" }],
];

/** Return the names of `assets`. */
const names = (assets: readonly { name: string }[]) => assets.map((a) => a.name);

describe("Systems", () => {
  test("finds each plant: what makes its water, its pumps, its terminals, and what it serves", () => {
    const plants = Systems.of(proj(STM)).plants();
    assert.deepEqual(plants.map((p) => [p.id, p.name, p.loop, names(p.makers), names(p.pumps), names(p.terminals),
      names(p.loads)]), [
      ["plant:a.7", "Condenser Water", "condenser", ["DC-1"], ["CWP-1", "CWP-2"], [], ["AC-1", "WSHP-1"]],
      ["plant:a.10", "Hot Water", "hot", ["HWB-1"], ["HWP-1", "HWP-2"], ["CUH-1"], ["CUH-1", "VAV-1-01"]],
    ]);
  });

  test("a terminal is fed only by one plant, feeds nothing, and isn't an air handler", () => {
    const p = proj([["a.1", "B-1", "mech.boiler"], ["a.2", "HWP-1", "mech.pump", ["a.1"]],
      ["a.3", "CH-1", "mech.chiller"], ["a.4", "CHWP-1", "mech.pump", ["a.3"]],
      ["a.5", "UH-1", "mech.unit_heater", ["a.2"]], ["a.6", "FCU-1", "mech.fcu", ["a.2"]],
      ["a.7", "UH-2", "mech.unit_heater", ["a.2", "a.4"]], ["a.8", "RAD-1", "mech.radiator", ["a.2"]],
      ["a.9", "RAD-2", "mech.radiator", ["a.8"]]]);
    const systems = Systems.of(p);
    assert.deepEqual(systems.plants().map((x) => names(x.terminals)), [["UH-1"], []]);
    assert.equal(systems.groupOf(p.asset("a.5")!)?.name, "Hot Water");
  });

  test("an asset is in the plant it makes water for or pumps it in", () => {
    const p = proj(STM);
    const systems = Systems.of(p);
    assert.equal(systems.plantOf(p.asset("a.12")!)?.id, "plant:a.10");
    assert.equal(systems.plantOf(p.asset("a.7")!)?.id, "plant:a.7");
    assert.equal(systems.plantOf(p.asset("a.3")!), undefined);
    assert.equal(systems.plantOf(p.asset("a.13")!)?.id, "plant:a.10");
  });

  test("an asset hangs under what feeds it air, though a pump is listed first", () => {
    const p = proj(STM);
    const parent = (id: string) => Systems.of(p).parent(p.asset(id)!)?.name;
    assert.deepEqual(["a.4", "a.6"].map(parent), ["AC-1", "WSHP-1"]);
  });

  test("an asset fed only water, or in a plant, hangs under nothing", () => {
    const p = proj(STM);
    const parent = (id: string) => Systems.of(p).parent(p.asset(id)!);
    assert.deepEqual(["a.5", "a.13", "a.8", "a.10"].map(parent), [undefined, undefined, undefined, undefined]);
  });

  test("an asset fed by something that is neither air nor water hangs under it", () => {
    const p = proj([["a.1", "MDP", "elec.panel"], ["a.2", "EF-1", "mech.fan", ["a.1"]]]);
    assert.equal(Systems.of(p).parent(p.asset("a.2")!)?.name, "MDP");
  });

  test("finds outside air: the fans and heat wheels that feed air handlers, in the order air goes", () => {
    const groups = Systems.of(proj(STM)).outsideAir();
    assert.deepEqual(groups.map((g) => [g.id, g.name, names(g.assets), names(g.serves)]), [
      ["air:a.2", "Outside Air", ["ERW-1", "OAF-1", "EF-1"], ["AC-1", "AC-2"]],
    ]);
  });

  test("an air handler fed by outside air heads its system, and outside air hangs under nothing", () => {
    const p = proj(STM);
    const systems = Systems.of(p);
    assert.deepEqual(["a.1", "a.2", "a.3", "a.14"].map((id) => systems.parent(p.asset(id)!)),
      [undefined, undefined, undefined, undefined]);
    assert.deepEqual(["a.1", "a.2", "a.3"].map((id) => systems.groupOf(p.asset(id)!)?.name),
      ["Outside Air", "Outside Air", undefined]);
    assert.equal(systems.groupOf(p.asset("a.11")!)?.name, "Hot Water");
  });

  test("a return main brings air back to what it feeds, and is in no outside air group, though a wheel is", () => {
    const p = proj(STM);
    const systems = Systems.of(p);
    const back = (id: string) => systems.returnAirTo(p.asset(id)!)?.name;
    assert.deepEqual(["a.3", "a.14", "a.2", "a.5"].map(back), ["RA-1", "RA-1", "RA-1", undefined]);
    assert.deepEqual(["a.16", "a.15", "a.3"].map((id) => systems.isReturn(p.asset(id)!)), [true, false, false]);
    assert.equal(systems.groupOf(p.asset("a.16")!), undefined);
    assert.equal(systems.parent(p.asset("a.16")!), undefined);
  });

  test("outside air is in the order air goes through it, not by name", () => {
    const p = proj([["a.1", "Z-OAF", "mech.fan"], ["a.2", "A-ERW", "mech.heat_wheel", ["a.1"]],
      ["a.3", "AHU-1", "mech.ahu", ["a.2"]]]);
    assert.deepEqual(names(Systems.of(p).outsideAir()[0].assets), ["Z-OAF", "A-ERW"]);
  });

  test("the outside air to an air handler is what its air comes through, in order, without the relief fan", () => {
    const p = proj(STM);
    const to = (id: string) => names(Systems.of(p).outsideAirTo(p.asset(id)!));
    assert.deepEqual(["a.3", "a.14", "a.5"].map(to), [["ERW-1", "OAF-1"], ["ERW-1", "OAF-1"], []]);
  });

  test("a relief fan listed first is passed over for the fan bringing outside air", () => {
    const p = new Proj({
      meta: { id: 1, name: "Test", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
      zones: [],
      spaces: [],
      assets: ([["a.1", "EF-1", "mech.fan", [], "relief"], ["a.2", "OAF-1", "mech.fan", [], "outside"],
        ["a.3", "ERW-1", "mech.heat_wheel", ["a.1", "a.2"], undefined],
        ["a.4", "AHU-1", "mech.ahu", ["a.3"], undefined]] as const)
        .map(([id, name, type, fedBy, stream]) => ({ id, name, type, parentZoneIds: [], fedByAssetIds: [...fedBy],
          sourceIds: [], props: stream === undefined ? {} : { air_stream: stream } as Record<string, string> })),
      sources: [],
      sourceMaps: [],
    });
    const systems = Systems.of(p);
    assert.deepEqual(names(systems.outsideAirTo(p.asset("a.4")!)), ["OAF-1", "ERW-1"]);
    assert.deepEqual(names(systems.outsideAir()[0].assets), ["OAF-1", "ERW-1", "EF-1"]);
  });

  test("an AHU or heat pump is an air handler, a fan or VAV isn't", () => {
    const p = proj(STM);
    const systems = Systems.of(p);
    assert.deepEqual(["a.3", "a.5", "a.1", "a.4"].map((id) => systems.isHandler(p.asset(id)!)),
      [true, true, false, false]);
  });

  test("a fan whose air stream is exhaust, or a hood, is exhaust; a relief fan isn't", () => {
    const p = new Proj({
      meta: { id: 1, name: "Test", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
      zones: [],
      spaces: [],
      assets: ([["a.1", "mech.fan", "exhaust"], ["a.2", "mech.fan", "relief"], ["a.3", "mech.fan", undefined],
        ["a.4", "mech.kitchen_hood", undefined], ["a.5", "mech.ahu", undefined]] as const)
        .map(([id, type, stream]) => ({ id, name: id, type, parentZoneIds: [], fedByAssetIds: [], sourceIds: [],
          props: stream === undefined ? {} : { air_stream: stream } as Record<string, string> })),
      sources: [],
      sourceMaps: [],
    });
    const systems = Systems.of(p);
    assert.deepEqual(["a.1", "a.2", "a.3", "a.4", "a.5"].map((id) => systems.isExhaust(p.asset(id)!)),
      [true, false, false, true, false]);
  });

  test("a DOAS feeding an AHU heads it, as it conditions air itself", () => {
    const p = proj([["a.1", "DOAS-1", "mech.doas"], ["a.2", "AHU-1", "mech.ahu", ["a.1"]],
      ["a.3", "VAV-1", "mech.vav", ["a.2"]]]);
    const systems = Systems.of(p);
    assert.deepEqual([names(systems.path(p.asset("a.3")!)), systems.outsideAir()], [["DOAS-1", "AHU-1"], []]);
  });

  test("an ERV or fan that feeds no air handler heads its own system", () => {
    const p = proj([["a.1", "ERV-1", "mech.erv"], ["a.2", "VAV-1", "mech.vav", ["a.1"]],
      ["a.3", "EF-1", "mech.fan"]]);
    const systems = Systems.of(p);
    assert.deepEqual([systems.parent(p.asset("a.2")!)?.name, systems.outsideAir()], ["ERV-1", []]);
  });

  test("outside air groups not joined are named for their first asset too", () => {
    const p = proj([["a.1", "OAF-1", "mech.fan"], ["a.2", "AHU-1", "mech.ahu", ["a.1"]],
      ["a.3", "OAF-2", "mech.fan"], ["a.4", "AHU-2", "mech.ahu", ["a.3"]]]);
    assert.deepEqual(names(Systems.of(p).outsideAir()), ["Outside Air (OAF-1)", "Outside Air (OAF-2)"]);
  });

  test("a pump fed by a pump is in the same plant", () => {
    const p = proj([["a.1", "CH-1", "mech.chiller"], ["a.2", "PCHWP-1", "mech.pump", ["a.1"]],
      ["a.3", "SCHWP-1", "mech.pump", ["a.2"]], ["a.4", "AHU-1", "mech.ahu", ["a.3"]]]);
    const plants = Systems.of(p).plants();
    assert.deepEqual(plants.map((x) => [x.name, names(x.pumps), names(x.loads)]),
      [["Chilled Water", ["PCHWP-1", "SCHWP-1"], ["AHU-1"]]]);
  });

  test("plants with the same water are named for their first asset too", () => {
    const p = proj([["a.1", "B-1", "mech.boiler"], ["a.2", "B-3", "mech.boiler"], ["a.3", "HWP-1", "mech.pump", ["a.1"]],
      ["a.4", "HWP-3", "mech.pump", ["a.2"]]]);
    assert.deepEqual(names(Systems.of(p).plants()), ["Hot Water (B-1)", "Hot Water (B-3)"]);
  });

  test("a pump whose water isn't known is in a plant named for water", () => {
    const p = proj([["a.1", "P-1", "mech.pump"]]);
    assert.deepEqual(Systems.of(p).plants().map((x) => [x.name, x.loop]), [["Water", undefined]]);
  });

  test("an asset's path is what it hangs under, top first", () => {
    const p = proj(STM);
    assert.deepEqual(names(Systems.of(p).path(p.asset("a.4")!)), ["AC-1"]);
  });

  test("the path of an asset in a plant, or fed only water, is empty", () => {
    const p = proj(STM);
    const systems = Systems.of(p);
    assert.deepEqual([systems.path(p.asset("a.11")!), systems.path(p.asset("a.13")!)], [[], []]);
  });

  test("a loop in what feeds what doesn't make a path go on forever", () => {
    const p = proj([["a.1", "AHU-1", "mech.ahu", ["a.2"]], ["a.2", "AHU-2", "mech.ahu", ["a.1"]]]);
    assert.deepEqual(names(Systems.of(p).path(p.asset("a.1")!)), ["AHU-2"]);
  });

  test("the systems of a project are worked out once", () => {
    const p = proj(STM);
    assert.equal(Systems.of(p), Systems.of(p));
  });
});
