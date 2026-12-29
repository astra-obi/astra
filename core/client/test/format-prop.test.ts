// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Proj } from "@astra-obi/shared/proj";
import { formatProp } from "../src/format-prop.ts";

/** Return a project whose currency is `currency`. */
function projIn(currency: string): Proj {
  return new Proj({
    meta: { id: 1, name: "HQ", version: "1", city: "", tz: "New_York", currency, localeTempUnit: "F" },
    zones: [], spaces: [], systems: [], assets: [], sources: [], sourceMaps: [],
  });
}

/** Return `val` formatted as a prop of type `type`, in `currency`. */
function format(type: string, val: string, currency = "USD"): string {
  return formatProp({ id: "x", name: "X", type, desc: "" }, val, projIn(currency));
}

describe("formatProp", () => {
  test("shows a date as the same day in any time zone", () => {
    const want = new Date(2019, 7, 15).toLocaleDateString(undefined, { dateStyle: "medium" });
    const tz = process.env.TZ;
    try {
      for (const zone of ["America/Los_Angeles", "UTC", "Pacific/Auckland"]) {
        process.env.TZ = zone;
        assert.equal(format("date", "2019-08-15"), want);
      }
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });

  test("shows a currency from its minor units, with cents only if it has some", () => {
    const money = (val: number, currency: string, digits: number) => new Intl.NumberFormat(undefined, {
      style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(val);
    assert.equal(format("currency", "1250000"), money(12500, "USD", 0));
    assert.equal(format("currency", "1250050"), money(12500.5, "USD", 2));
    assert.equal(format("currency", "12500", "JPY"), money(12500, "JPY", 0));
  });

  test("shows a duration in words", () => {
    assert.equal(format("duration", "P20Y"), "20 years");
    assert.equal(format("duration", "P1Y6M"), "1 year, 6 months");
    assert.equal(format("duration", "P2W"), "2 weeks");
  });

  test("shows one of a fixed set of values as words", () => {
    const def = { id: "fluid_loop", name: "Fluid Loop", type: "text", desc: "", values: ["chilled_water"] };
    assert.equal(formatProp(def, "chilled_water", projIn("USD")), "Chilled water");
    assert.equal(formatProp(def, "glycol_loop", projIn("USD")), "glycol_loop");
  });

  test("leaves text, and what it can't read, as it is", () => {
    for (const [type, val] of [
      ["text", "CGAM_130"], ["quantity", "25 kW"],
      ["date", "2019"], ["date", "2019-02-31"], ["date", "2019-13-01"],
      ["currency", ""], ["currency", "about 500"],
      ["duration", "P"], ["duration", "20 years"], ["duration", "PT8H"],
    ]) {
      assert.equal(format(type, val), val);
    }
    assert.equal(format("currency", "500", "not a code"), "500");
  });
});
