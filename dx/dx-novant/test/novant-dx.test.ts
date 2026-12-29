// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Finding as NovantFinding, System as NovantSystem, TrendData as NovantTrendData } from "@novant/sdk";
import { chunks, finding, monthSpans, system, trendFrame } from "../src/novant-dx.ts";

describe("system", () => {
  /** A system as /v1/systems has it. */
  const s: NovantSystem = {
    id: "sys.6",
    name: "Hot Water",
    type: "water",
    feeds_system_ids: ["sys.1", "sys.2"],
    feeds_space_ids: ["sp.79"],
    props: { fluid_loop: "hot_water" },
    ontology: { brick: "Hot_Water_System" },
    assets: [
      { id: "a.34", name: "B-1", type: "mech.boiler", parent_system_ids: ["sys.6"] },
      { id: "a.35", name: "HWP-1", type: "mech.pump", parent_system_ids: ["sys.6"], fed_by_asset_ids: ["a.34"] },
    ],
  };

  test("its fields in Astra's names, its assets by id, and a list left out as empty", () => {
    assert.deepEqual(system(s), {
      id: "sys.6",
      name: "Hot Water",
      type: "water",
      assetIds: ["a.34", "a.35"],
      fedBySystemIds: [],
      feedsSystemIds: ["sys.1", "sys.2"],
      feedsSpaceIds: ["sp.79"],
      props: { fluid_loop: "hot_water" },
    });
  });
});

describe("trendFrame", () => {
  /** Novant's trend data for two hours, as /v1/trends has it. */
  const res = {
    proj_id: 1,
    start: "2026-12-17T00:00:00-05:00",
    end: "2026-12-17T23:59:00-05:00",
    tz: "New_York",
    interval: "1hr",
    aggregate: "mean",
    point_ids: ["s.14.1", "s.14.2"],
    trends: [
      { ts: "2026-12-17T00:00:00-05:00", "s.14.1": 28.166, "s.14.2": "na" },
      { ts: "2026-12-17T01:00:00-05:00", "s.14.1": null, "s.14.2": 28.472 },
    ],
  } as NovantTrendData;

  test("rows become the times, and each point's vals, as epoch ms", () => {
    assert.deepEqual(trendFrame(res, ["s.14.1", "s.14.2"]).toJSON(), {
      start: Date.UTC(2026, 11, 17, 5),
      end: Date.UTC(2026, 11, 18, 4, 59),
      interval: "1hr",
      aggregate: "mean",
      ts: [Date.UTC(2026, 11, 17, 5), Date.UTC(2026, 11, 17, 6)],
      pointIds: ["s.14.1", "s.14.2"],
      vals: { "s.14.1": [28.166, null], "s.14.2": ["na", 28.472] },
    });
  });

  test("a point with no column has a null for each time", () => {
    assert.deepEqual(trendFrame(res, ["s.9.9"]).vals("s.9.9"), [null, null]);
  });
});

describe("finding", () => {
  /** A finding as /v1/findings has it. */
  const f: NovantFinding = {
    id: "f.12",
    inspector: "skyspark",
    inspector_rule: "heat_cool",
    month: "2026-11",
    title: "Simultaneous heating and cooling",
    details: "Heating and cooling **at once**.",
    recommendation: null,
    zone_ids: [],
    space_ids: ["sp.3"],
    asset_ids: ["a.1", "a.2"],
    source_ids: [],
    minutes: 2460,
    avoidable_cost: 124050,
    created_at: "2026-11-02T00:00:00Z",
    updated_at: "2026-11-30T00:00:00Z",
  };

  test("its fields in Astra's names, and what was not reported left out", () => {
    assert.deepEqual(finding(f, "USD"), {
      id: "f.12",
      inspector: "skyspark",
      rule: "heat_cool",
      month: "2026-11",
      title: "Simultaneous heating and cooling",
      details: "Heating and cooling **at once**.",
      recommendation: undefined,
      zoneIds: [],
      spaceIds: ["sp.3"],
      assetIds: ["a.1", "a.2"],
      sourceIds: [],
      minutes: 2460,
      avoidableCost: 1240.5,
    });
  });

  test("its avoidable cost in whole units of the currency", () => {
    assert.equal(finding(f, "JPY").avoidableCost, 124050);
    assert.equal(finding({ ...f, avoidable_cost: null }, "USD").avoidableCost, undefined);
  });
});

describe("monthSpans", () => {
  test("a span of at most the max is one", () => {
    assert.deepEqual(monthSpans("2026-01", "2026-12", 12), [["2026-01", "2026-12"]]);
    assert.deepEqual(monthSpans("2026-11", "2026-11", 12), [["2026-11", "2026-11"]]);
  });

  test("a longer span is split, across years", () => {
    assert.deepEqual(monthSpans("2025-01", "2026-12", 12), [["2025-01", "2025-12"], ["2026-01", "2026-12"]]);
    assert.deepEqual(monthSpans("2025-06", "2026-08", 12), [["2025-06", "2026-05"], ["2026-06", "2026-08"]]);
  });
});

describe("chunks", () => {
  test("items come in groups of the size, the last holding what is left", () => {
    assert.deepEqual(chunks(["s.1", "s.2", "s.3", "s.4", "s.5"], 2), [["s.1", "s.2"], ["s.3", "s.4"], ["s.5"]]);
  });

  test("no items make no groups", () => {
    assert.deepEqual(chunks([], 10), []);
  });
});
