// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset } from "@astra-obi/shared/model";
import { isExhaust, isReturn } from "../src/client/air-stream.ts";

/** Return an asset of `type`, with `stream` as its `air_stream`. */
function asset(type: string, stream?: string): Asset {
  return { id: "a.1", name: "EF-1", type,
    parentZoneIds: [], parentSystemIds: [], fedByAssetIds: [], fedBySystemIds: [], sourceIds: [],
    props: stream === undefined ? {} : { air_stream: stream } };
}

describe("isExhaust", () => {
  test("is true for a fan whose air stream is exhaust, and for a hood", () => {
    assert.deepEqual([asset("mech.fan", "exhaust"), asset("mech.kitchen_hood"), asset("mech.fume_hood")].map(isExhaust),
      [true, true, true]);
  });

  test("is false for a relief fan, a fan that doesn't say, and an AHU", () => {
    assert.deepEqual([asset("mech.fan", "relief"), asset("mech.fan"), asset("mech.ahu")].map(isExhaust),
      [false, false, false]);
  });
});

describe("isReturn", () => {
  test("is true only for what has return as its air stream", () => {
    assert.deepEqual([asset("mech.fan", "return"), asset("mech.fan", "relief"), asset("mech.duct")].map(isReturn),
      [true, false, false]);
  });
});
