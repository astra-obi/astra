// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Proj } from "@astra-obi/shared/proj";
import type { PropDef } from "@astra-obi/shared/type-defs";

//////////////////////////////////////////////////////////////////////////
// formatProp
//////////////////////////////////////////////////////////////////////////

/**
 * Return `val`, the value of a prop defined by `def`, as text to
 * show in project `proj`:
 *
 *     const def = cx.typeDefs().assetProps.find((d) => d.id === "expected_life")!;
 *     formatProp(def, "P20Y", cx.proj());   // "20 years"
 *
 * A date is shown as people there write it, a currency in the
 * project's own, a duration in words, and one of a fixed set of
 * values as words: "Chilled water" for "chilled_water". Any
 * other value, or one that can't be read as its type, is
 * returned as it is.
 */
export function formatProp(def: PropDef, val: string, proj: Proj): string {
  if (def.values?.includes(val)) {
    const words = val.replaceAll("_", " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  switch (def.type) {
    case "date":     return formatDate(val) ?? val;
    case "currency": return formatCurrency(val, proj.meta.currency) ?? val;
    case "duration": return formatDuration(val) ?? val;
    default:         return val;
  }
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return date `val`, as "YYYY-MM-DD", in words: "Aug 15, 2019";
 * or `undefined` if it isn't one. It is read and shown in UTC,
 * so it is the same day in every time zone.
 */
function formatDate(val: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    return undefined;
  }
  const date = new Date(`${val}T00:00:00Z`);
  // a day its month doesn't have is invalid, or rolls over
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== val) {
    return undefined;
  }
  return date.toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" });
}

/**
 * Return `val`, a whole number of minor units of `currency`,
 * such as cents, as an amount: "$12,500", or "$12,500.50"; or
 * `undefined` if it isn't one.
 */
function formatCurrency(val: string, currency: string): string | undefined {
  if (!/^-?\d+$/.test(val)) {
    return undefined;
  }
  try {
    const format = new Intl.NumberFormat(undefined, {
      style: "currency", currency, trailingZeroDisplay: "stripIfInteger",
    });
    const digits = new Intl.NumberFormat("en", { style: "currency", currency })
      .resolvedOptions().maximumFractionDigits ?? 2;
    return format.format(Number(val) / 10 ** digits);
  } catch {
    // not a currency code
    return undefined;
  }
}

/**
 * Return `val`, an ISO 8601 duration of days or longer, in
 * words: "1 year, 6 months" for "P1Y6M"; or `undefined` if it
 * isn't one.
 */
function formatDuration(val: string): string | undefined {
  const m = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$/.exec(val);
  if (m === null) {
    return undefined;
  }
  const parts = ["year", "month", "week", "day"].flatMap((unit, i) => {
    const n = Number(m[i + 1] ?? 0);
    return n === 0 ? [] : [`${n} ${unit}${n === 1 ? "" : "s"}`];
  });
  return parts.length === 0 ? undefined : parts.join(", ");
}
