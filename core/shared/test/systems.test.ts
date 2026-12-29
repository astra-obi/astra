// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Proj } from "../src/proj.ts";
import { type DerivedSystem, Systems } from "../src/systems.ts";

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
    systems: [],
    assets: specs.map(([id, name, type, fedBy = [], props = {}]) => ({ id, name, type,
      parentZoneIds: [], parentSystemIds: [],
      fedByAssetIds: fedBy, fedBySystemIds: [], sourceIds: [], props })),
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

/** Return the outside air of `systems`. */
function outsideAir(systems: Systems): DerivedSystem[] {
  return systems.all().filter((s) => s.kind === "air" && s.head === undefined);
}

/** Return the names of `assets`. */
const names = (assets: readonly { name: string }[]) => assets.map((a) => a.name);

describe("Systems", () => {
  test("finds each plant: what makes its water, its pumps, its terminals, and what it serves", () => {
    const plants = Systems.of(proj(STM)).plants();
    assert.deepEqual(plants.map((p) => [p.id, p.name, p.loop, names(p.makers), names(p.pumps), names(p.terminals),
      names(p.serves)]), [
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
    assert.equal(systems.systemOf(p.asset("a.5")!)?.name, "Hot Water");
  });

  test("an asset is in the plant it makes water for or pumps it in, not one that serves it", () => {
    const p = proj(STM);
    const systems = Systems.of(p);
    assert.equal(systems.systemOf(p.asset("a.12")!)?.id, "plant:a.10");
    assert.equal(systems.systemOf(p.asset("a.7")!)?.id, "plant:a.7");
    assert.equal(systems.systemOf(p.asset("a.3")!)?.id, "air:a.3");
    assert.equal(systems.systemOf(p.asset("a.13")!)?.id, "plant:a.10");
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
    const groups = outsideAir(Systems.of(proj(STM)));
    assert.deepEqual(groups.map((g) => [g.id, g.name, names(g.assets), names(g.serves)]), [
      ["air:a.2", "Outside Air", ["ERW-1", "OAF-1", "EF-1"], ["AC-1", "AC-2"]],
    ]);
  });

  test("an air handler fed by outside air heads its system, and outside air hangs under nothing", () => {
    const p = proj(STM);
    const systems = Systems.of(p);
    assert.deepEqual(["a.1", "a.2", "a.3", "a.14"].map((id) => systems.parent(p.asset(id)!)),
      [undefined, undefined, undefined, undefined]);
    assert.deepEqual(["a.1", "a.2", "a.3"].map((id) => systems.systemOf(p.asset(id)!)?.name),
      ["Outside Air", "Outside Air", "AC-1"]);
    assert.equal(systems.systemOf(p.asset("a.11")!)?.name, "Hot Water");
  });

  test("a return main brings air back to what it feeds, and is in no system, though a wheel is", () => {
    const p = proj(STM);
    const systems = Systems.of(p);
    const back = (id: string) => systems.returnAirTo(p.asset(id)!)?.name;
    assert.deepEqual(["a.3", "a.14", "a.2", "a.5"].map(back), ["RA-1", "RA-1", "RA-1", undefined]);
    assert.equal(systems.systemOf(p.asset("a.16")!), undefined);
    assert.equal(systems.parent(p.asset("a.16")!), undefined);
  });

  test("outside air is in the order air goes through it, not by name", () => {
    const p = proj([["a.1", "Z-OAF", "mech.fan"], ["a.2", "A-ERW", "mech.heat_wheel", ["a.1"]],
      ["a.3", "AHU-1", "mech.ahu", ["a.2"]]]);
    assert.deepEqual(names(outsideAir(Systems.of(p))[0].assets), ["Z-OAF", "A-ERW"]);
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
      systems: [],
      assets: ([["a.1", "EF-1", "mech.fan", [], "relief"], ["a.2", "OAF-1", "mech.fan", [], "outside"],
        ["a.3", "ERW-1", "mech.heat_wheel", ["a.1", "a.2"], undefined],
        ["a.4", "AHU-1", "mech.ahu", ["a.3"], undefined]] as const)
        .map(([id, name, type, fedBy, stream]) => ({ id, name, type,
          parentZoneIds: [], parentSystemIds: [], fedByAssetIds: [...fedBy], fedBySystemIds: [],
          sourceIds: [], props: stream === undefined ? {} : { air_stream: stream } as Record<string, string> })),
      sources: [],
      sourceMaps: [],
    });
    const systems = Systems.of(p);
    assert.deepEqual(names(systems.outsideAirTo(p.asset("a.4")!)), ["OAF-1", "ERW-1"]);
    assert.deepEqual(names(outsideAir(systems)[0].assets), ["OAF-1", "ERW-1", "EF-1"]);
  });

  test("an air handler heads a system, which serves what hangs under it", () => {
    const p = proj([...STM, ["a.17", "IAQ-1", "mech.iaq", ["a.4"]]]);
    const headed = Systems.of(p).all().filter((s) => s.head !== undefined);
    assert.deepEqual(headed.map((s) => [s.id, s.name, s.kind, s.head!.name, names(s.assets), names(s.serves)]), [
      ["air:a.3", "AC-1", "air", "AC-1", ["AC-1"], ["IAQ-1", "VAV-1-01"]],
      ["air:a.14", "AC-2", "air", "AC-2", ["AC-2"], []],
      ["air:a.5", "WSHP-1", "air", "WSHP-1", ["WSHP-1"], ["VAV-3-01"]],
    ]);
  });

  test("lists every system: outside air, then each air handler's, then the plants", () => {
    const systems = Systems.of(proj(STM)).all();
    assert.deepEqual(systems.map((s) => [s.name, s.kind]), [["Outside Air", "air"], ["AC-1", "air"], ["AC-2", "air"],
      ["WSHP-1", "air"], ["Condenser Water", "water"], ["Hot Water", "water"]]);
  });

  test("what an air handler serves is in its system, and what is under none is in no system", () => {
    const p = proj([...STM, ["a.17", "IAQ-1", "mech.iaq", ["a.4"]], ["a.18", "EF-2", "mech.fan"]]);
    const systems = Systems.of(p);
    assert.deepEqual(["a.4", "a.17", "a.6", "a.3", "a.18"].map((id) => systems.systemOf(p.asset(id)!)?.name),
      ["AC-1", "AC-1", "WSHP-1", "AC-1", undefined]);
  });

  test("a plant's assets are what makes its water, its pumps, then its terminals", () => {
    assert.deepEqual(Systems.of(proj(STM)).plants().map((s) => names(s.assets)),
      [["DC-1", "CWP-1", "CWP-2"], ["HWB-1", "HWP-1", "HWP-2", "CUH-1"]]);
  });

  test("a DOAS feeding an AHU heads it, as it conditions air itself", () => {
    const p = proj([["a.1", "DOAS-1", "mech.doas"], ["a.2", "AHU-1", "mech.ahu", ["a.1"]],
      ["a.3", "VAV-1", "mech.vav", ["a.2"]]]);
    const systems = Systems.of(p);
    assert.deepEqual([names(systems.path(p.asset("a.3")!)), outsideAir(systems)], [["DOAS-1", "AHU-1"], []]);
  });

  test("an air handler fed by another heads its own system, which the other serves", () => {
    const p = proj([["a.1", "DOAS-1", "mech.doas"], ["a.2", "AHU-1", "mech.ahu", ["a.1"]],
      ["a.3", "VAV-1", "mech.vav", ["a.2"]]]);
    const systems = Systems.of(p);
    assert.deepEqual(systems.all().map((s) => [s.name, names(s.serves)]), [["AHU-1", ["VAV-1"]], ["DOAS-1", ["AHU-1"]]]);
    assert.equal(systems.systemOf(p.asset("a.3")!)?.name, "AHU-1");
  });

  test("an ERV or fan that feeds no air handler isn't outside air", () => {
    const p = proj([["a.1", "ERV-1", "mech.erv"], ["a.2", "VAV-1", "mech.vav", ["a.1"]],
      ["a.3", "EF-1", "mech.fan"]]);
    const systems = Systems.of(p);
    assert.deepEqual([systems.parent(p.asset("a.2")!)?.name, outsideAir(systems)], ["ERV-1", []]);
  });

  test("outside air not joined is named for their first asset too", () => {
    const p = proj([["a.1", "OAF-1", "mech.fan"], ["a.2", "AHU-1", "mech.ahu", ["a.1"]],
      ["a.3", "OAF-2", "mech.fan"], ["a.4", "AHU-2", "mech.ahu", ["a.3"]]]);
    assert.deepEqual(names(outsideAir(Systems.of(p))), ["Outside Air (OAF-1)", "Outside Air (OAF-2)"]);
  });

  test("a pump fed by a pump is in the same plant", () => {
    const p = proj([["a.1", "CH-1", "mech.chiller"], ["a.2", "PCHWP-1", "mech.pump", ["a.1"]],
      ["a.3", "SCHWP-1", "mech.pump", ["a.2"]], ["a.4", "AHU-1", "mech.ahu", ["a.3"]]]);
    const plants = Systems.of(p).plants();
    assert.deepEqual(plants.map((x) => [x.name, names(x.pumps), names(x.serves)]),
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
