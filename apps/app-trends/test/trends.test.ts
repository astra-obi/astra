// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset, Point, System } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import { chartGroups } from "../src/client/chart-groups.ts";
import { MAX_POINTS, Picked } from "../src/client/picked.ts";
import { searchPoints } from "../src/client/point-search.ts";
import { byAsset, itemPoints, type PointItem, pointTree } from "../src/client/point-tree.ts";

//////////////////////////////////////////////////////////////////////////
// Fixtures
//////////////////////////////////////////////////////////////////////////

/**
 * Return asset `id` of type `type`, fed by `fedBy`, in
 * `systems`, with source `s.{id}`.
 */
function asset(id: string, name: string, type: string, fedBy: string[] = [], systems: string[] = []): Asset {
  return {
    id, name, type,
    parentZoneIds: [], parentSystemIds: systems, fedByAssetIds: fedBy, fedBySystemIds: [],
    sourceIds: [`s.${id}`], props: {},
  };
}

/** Return system `id` of type `type`, of `assetIds`. */
function system(id: string, name: string, type: string, assetIds: string[]): System {
  return { id, name, type, assetIds, fedBySystemIds: [], feedsSystemIds: [], feedsSpaceIds: [], props: {} };
}

/** Return point `id` of kind `kind`, in unit `unit`. */
function point(id: string, kind: Point["kind"] = "num", unit?: string): Point {
  return { id, name: id, type: "", addr: "", kind, unit, writable: false, props: {} };
}

/**
 * A building with an AHU feeding two VAVs, a boiler, a heat
 * exchanger between its loop and another, and a meter in no
 * system; each with a temperature and a fan status point.
 */
function proj(): Proj {
  const assets = [
    asset("ahu", "AHU-1", "mech.ahu", [], ["sys.3"]),
    asset("vav10", "VAV-10", "mech.vav", ["ahu"], ["sys.3"]),
    asset("vav2", "VAV-2", "mech.vav", ["ahu"], ["sys.3"]),
    asset("boiler", "B-1", "mech.boiler", [], ["sys.1"]),
    asset("hx", "HX-1", "mech.hx", ["boiler"], ["sys.1", "sys.2"]),
    asset("meter", "Main Meter", "elec.meter"),
  ];
  return new Proj({
    meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
    zones: [],
    spaces: [],
    systems: [
      system("sys.1", "Hot Water", "water", ["boiler", "hx"]),
      system("sys.2", "Loop", "water", ["hx"]),
      system("sys.3", "Floor 1 Air", "air", ["ahu", "vav10", "vav2"]),
    ],
    assets,
    sources: assets.map((a) => ({
      id: `s.${a.id}`, name: a.name, type: "bacnet", addr: "", enabled: true, bound: true, sourceMapId: "sm.1",
    })),
    sourceMaps: [{
      id: "sm.1",
      name: "Unit",
      points: [
        { id: 1, name: "Temp", type: "temp", addr: "av.1", kind: "num", unit: "°F", writable: false, props: {} },
        { id: 2, name: "Fan", type: "fan", addr: "bv.1", kind: "bool", writable: false, props: {} },
      ],
    }],
  });
}

/** Return each item's label, with its children's, as a tree. */
function labels(items: readonly PointItem[]): unknown[] {
  return items.map((i) => i.children.length === 0 ? i.label : [i.label, labels(i.children)]);
}

/** Return an element on the screen, or not, to watch with. */
function elem(isConnected = true): { isConnected: boolean } {
  return { isConnected };
}

//////////////////////////////////////////////////////////////////////////
// Tests
//////////////////////////////////////////////////////////////////////////

describe("pointTree", () => {
  test("each asset shows its points by name, in a folder if it has assets under it", () => {
    assert.deepEqual(labels(pointTree(proj())), [
      ["Air", [["AHU-1", [["Points", ["Fan", "Temp"]], ["VAV-2", ["Fan", "Temp"]], ["VAV-10", ["Fan", "Temp"]]]]]],
      ["Hot Water", [["B-1", ["Fan", "Temp"]], ["HX-1", ["Fan", "Temp"]]]],
      ["Loop", [["HX-1", ["Fan", "Temp"]]]],
      ["Meters", [["Main Meter", ["Fan", "Temp"]]]],
    ]);
  });

  test("points can be checked, by their own ids, and groups and assets can't", () => {
    const [air] = pointTree(proj());
    const [ahu] = air.children;
    assert.deepEqual([air.id, air.group, air.checkable], ["air", true, undefined]);
    assert.deepEqual([ahu.id, ahu.group, ahu.checkable], ["ahu", false, undefined]);
    const [folder] = ahu.children;
    assert.deepEqual([folder.id, folder.note, folder.checkable], ["ahu/points", "2", undefined]);
    assert.deepEqual(folder.children.map((c) => [c.id, c.point, c.checkable]),
      [["s.ahu.2", "s.ahu.2", true], ["s.ahu.1", "s.ahu.1", true]]);
  });

  test("the points of an asset in two systems are in both, each item with its own id", () => {
    const points = itemPoints(pointTree(proj()));
    assert.deepEqual([...points].filter(([, point]) => point === "s.hx.1").map(([id]) => id),
      ["sys.1/hx/s.hx.1", "s.hx.1"]);
    assert.equal(points.size, 14);
  });
});

describe("byAsset", () => {
  test("points sort by the name of their asset, then their own", () => {
    const of = (name: string, id: string) => ({ asset: asset(name, name, "mech.vav"), point: point(id) });
    const points = [of("VAV-10", "a"), of("VAV-2", "Zone 10"), of("VAV-2", "Zone 2")];
    assert.deepEqual(points.sort(byAsset).map((p) => `${p.asset.name} ${p.point.name}`),
      ["VAV-2 Zone 2", "VAV-2 Zone 10", "VAV-10 a"]);
  });
});

describe("searchPoints", () => {
  const items = pointTree(proj());

  test("finds points by the words in their name and their asset's, in any case", () => {
    const { items: found, expanded, more } = searchPoints(items, "  TEMP vav-2 ", 100);
    assert.deepEqual(labels(found), [["Air", [["AHU-1", [["VAV-2", ["Temp"]]]]]]]);
    assert.deepEqual(expanded.toSorted(), ["ahu", "air", "vav2"]);
    assert.equal(more, false);
  });

  test("points found above other equipment are in an open folder that counts them", () => {
    const { items: [air], expanded } = searchPoints(items, "fan", 100);
    const [folder] = air.children[0].children;
    assert.deepEqual([folder.label, folder.note], ["Points", "1"]);
    assert.ok(expanded.includes("ahu/points"));
  });

  test("an asset found by its own name keeps all its points, collapsed", () => {
    const { items: found, expanded } = searchPoints(items, "ahu", 100);
    assert.deepEqual(labels(found), [["Air", [["AHU-1", ["Fan", "Temp"]]]]]);
    assert.deepEqual(expanded, ["air"]);
  });

  test("a group found by its own name keeps everything in it, collapsed", () => {
    const { items: found, expanded } = searchPoints(items, "hot water", 100);
    assert.deepEqual(found, [items[1]]);
    assert.deepEqual(expanded, []);
  });

  test("only the first matches are kept, from the top down", () => {
    const { items: found, more } = searchPoints(items, "temp", 2);
    assert.deepEqual(labels(found), [["Air", [["AHU-1", [["Points", ["Temp"]], ["VAV-2", ["Temp"]]]]]]]);
    assert.equal(more, true);
    assert.equal(searchPoints(items, "temp", 7).more, false);
  });

  test("nothing is found for no words, or words nothing has", () => {
    assert.deepEqual(searchPoints(items, "  ", 100).items, []);
    assert.deepEqual(searchPoints(items, "temp chiller", 100).items, []);
  });
});

describe("chartGroups", () => {
  test("points of one unit share a chart, in the order first picked", () => {
    const groups = chartGroups([
      point("a", "num", "°F"),
      point("b", "num", "%"),
      point("c", "bool"),
      point("d", "num", "°F"),
      point("e", "enum"),
      point("f", "bool"),
    ], 8);
    assert.deepEqual(groups.map((g) => g.map((p) => p.id)), [["a", "d"], ["b"], ["c", "f"], ["e"]]);
  });

  test("a unit with too many points for one chart is split across charts", () => {
    const points = ["a", "b", "c", "d", "e"].map((id) => point(id, "num", "°F"));
    assert.deepEqual(chartGroups(points, 2).map((g) => g.map((p) => p.id)), [["a", "b"], ["c", "d"], ["e"]]);
  });

  test("number points with no unit share a chart of their own", () => {
    const groups = chartGroups([point("a", "num"), point("b", "num", "°F"), point("c", "num")], 8);
    assert.deepEqual(groups.map((g) => g.map((p) => p.id)), [["a", "c"], ["b"]]);
  });
});

describe("Picked", () => {
  test("points are kept in the order picked, each once", () => {
    const picked = new Picked(["a", "b", "a"]);
    picked.add("c");
    picked.add("b");
    assert.deepEqual(picked.ids, ["a", "b", "c"]);
    picked.remove("b");
    assert.deepEqual(picked.ids, ["a", "c"]);
    assert.equal(picked.has("a"), true);
    assert.equal(picked.has("b"), false);
  });

  test("no more points can be picked once it is full", () => {
    const ids = Array.from({ length: MAX_POINTS }, (_, i) => `p${i}`);
    const picked = new Picked([...ids, "extra"]);
    assert.equal(picked.ids.length, MAX_POINTS);
    assert.equal(picked.isFull, true);
    assert.equal(picked.add("more"), false);
    assert.equal(picked.has("more"), false);
    picked.remove("p0");
    assert.equal(picked.add("more"), true);
  });

  test("each change is saved, and told to watchers still on the screen", () => {
    const saved: (readonly string[])[] = [];
    const picked = new Picked([], (ids) => saved.push(ids));
    const shown = elem();
    const gone = elem();
    let told = 0;
    let toldGone = 0;
    picked.watch(shown, () => told++);
    picked.watch(gone, () => toldGone++);
    picked.add("a");
    gone.isConnected = false;
    picked.add("b");
    picked.remove("c");
    picked.clear();
    assert.deepEqual(saved, [["a"], ["a", "b"], []]);
    assert.equal(told, 3);
    assert.equal(toldGone, 1);
  });
});
