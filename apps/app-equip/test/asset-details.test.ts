// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Asset, Props } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import { assetDetails, sentenceCase } from "../src/client/asset-details.ts";

const proj = new Proj({
  meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" },
  zones: [], systems: [], assets: [], sources: [], sourceMaps: [],
  spaces: [{ id: "sp.1", name: "Mechanical Room", type: "room", parentZoneIds: [], containsAssetIds: [],
    fedByAssetIds: [], fedBySystemIds: [], props: {} }],
});

const defs = [
  { id: "manufacturer", name: "Manufacturer", type: "text", desc: "" },
  { id: "serial_number", name: "Serial Number", type: "text", desc: "" },
  { id: "expected_life", name: "Expected Life", type: "duration", desc: "" },
];

/** Return the names and values of the details of an asset with `props`. */
function details(props: Props, parentSpaceId?: string): string[][] {
  const asset: Asset = { id: "a.1", name: "AHU-1", type: "mech.ahu", parentSpaceId,
    parentZoneIds: [], parentSystemIds: [],
    fedByAssetIds: [], fedBySystemIds: [], sourceIds: [], props };
  return assetDetails(proj, defs, asset).map((d) => [d.name, d.val]);
}

describe("assetDetails", () => {
  test("lists the location, then the props in the order Novant defines them", () => {
    assert.deepEqual(details({ expected_life: "P20Y", manufacturer: "Trane" }, "sp.1"), [
      ["Location", "Mechanical Room"],
      ["Manufacturer", "Trane"],
      ["Expected life", "20 years"],
    ]);
  });

  test("leaves out props that are blank, and a space the project doesn't have", () => {
    assert.deepEqual(details({ manufacturer: "", serial_number: " " }, "sp.9"), []);
  });

  test("lists props Novant doesn't define last, as they are", () => {
    assert.deepEqual(details({ custom_tag: "x_1", manufacturer: "Trane" }), [
      ["Manufacturer", "Trane"],
      ["custom_tag", "x_1"],
    ]);
  });
});

describe("sentenceCase", () => {
  test("lowers every word but the first, and those in capitals", () => {
    assert.equal(sentenceCase("Variable Air Volume Unit"), "Variable air volume unit");
    assert.equal(sentenceCase("Outside VAV Box"), "Outside VAV box");
  });
});
