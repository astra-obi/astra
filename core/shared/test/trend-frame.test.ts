// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { TrendFrame } from "../src/trend-frame.ts";

/** A frame of three hourly samples of two points. */
function frame(): TrendFrame {
  return new TrendFrame({
    start: 0,
    end: 86_340_000,
    interval: "1hr",
    aggregate: "mean",
    ts: [0, 3_600_000, 7_200_000],
    pointIds: ["s.1.2", "s.1.3"],
    vals: {
      "s.1.2": [72.1, 72.4, null],
      "s.1.3": [70, 70, "na"],
    },
  });
}

describe("TrendFrame", () => {
  test("a point's vals, one for each time", () => {
    assert.deepEqual(frame().vals("s.1.3"), [70, 70, "na"]);
  });

  test("a point it does not have throws, naming those it has", () => {
    assert.throws(() => frame().vals("s.9.9"), /no point "s.9.9" in trend frame: s.1.2, s.1.3/);
    assert.throws(() => frame().vals("constructor"), /no point "constructor"/);
    assert.throws(() => frame().each("s.9.9", () => {}), /no point "s.9.9"/);
  });

  test("each: every time, and a point's val then", () => {
    const seen: [number, number | "na" | null][] = [];
    frame().each("s.1.2", (ts, val) => seen.push([ts, val]));
    assert.deepEqual(seen, [[0, 72.1], [3_600_000, 72.4], [7_200_000, null]]);
  });

  test("eachRow: every time, and every point's val then, in pointIds order", () => {
    const seen: [number, (number | "na" | null)[]][] = [];
    frame().eachRow((ts, vals) => seen.push([ts, [...vals]]));
    assert.deepEqual(seen, [[0, [72.1, 70]], [3_600_000, [72.4, 70]], [7_200_000, [null, "na"]]]);
  });

  test("eachRow refills one list for each time", () => {
    const lists = new Set<unknown>();
    frame().eachRow((_, vals) => lists.add(vals));
    assert.equal(lists.size, 1);
  });

  test("its JSON makes the same frame", () => {
    const json = JSON.parse(JSON.stringify(frame()));
    assert.deepEqual(new TrendFrame(json).toJSON(), frame().toJSON());
    assert.deepEqual(Object.keys(json), ["start", "end", "interval", "aggregate", "ts", "pointIds", "vals"]);
  });
});
