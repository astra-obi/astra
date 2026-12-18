// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { TrendData as NovantTrendData } from "@novant/sdk";
import { trendFrame } from "../src/novant-dx.ts";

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
