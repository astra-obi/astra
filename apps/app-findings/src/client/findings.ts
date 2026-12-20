// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Finding } from "@astra-obi/shared/model";
import { ianaTz } from "@astra-obi/shared/tz";

//////////////////////////////////////////////////////////////////////////
// Ranges
//////////////////////////////////////////////////////////////////////////

/**
 * A range of months to see findings over: this month, last
 * month, or the last 3, 6, or 12 months, this one included.
 */
export type FindingRange = "month" | "last" | "3m" | "6m" | "12m";

/** The ranges, in order, each with a label and a title. */
export const RANGES: readonly { range: FindingRange; label: string; title: string }[] = [
  { range: "month", label: "This month", title: "This month so far" },
  { range: "last",  label: "Last month", title: "Last month" },
  { range: "3m",    label: "3 months",   title: "Last 3 months, this one included" },
  { range: "6m",    label: "6 months",   title: "Last 6 months, this one included" },
  { range: "12m",   label: "12 months",  title: "Last 12 months, this one included" },
];

/** Return true if `s` is a FindingRange. */
export function isFindingRange(s: unknown): s is FindingRange {
  return RANGES.some((r) => r.range === s);
}

/**
 * Return the first and last months of range `range`, given this
 * month, `month`.
 */
export function rangeMonths(range: FindingRange, month: string): { start: string; end: string } {
  switch (range) {
    case "month": return { start: month, end: month };
    case "last":  return { start: addMonths(month, -1), end: addMonths(month, -1) };
    case "3m":    return { start: addMonths(month, -2), end: month };
    case "6m":    return { start: addMonths(month, -5), end: month };
    case "12m":   return { start: addMonths(month, -11), end: month };
  }
}

//////////////////////////////////////////////////////////////////////////
// Months
//////////////////////////////////////////////////////////////////////////

/**
 * Return this month in time zone `tz`, as "YYYY-MM": a project's
 * months are in its own time zone.
 */
export function thisMonth(tz: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en", { timeZone: ianaTz(tz), year: "numeric", month: "2-digit" })
    .formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}`;
}

/**
 * Return the month `n` months after `month`; before, if `n` is
 * negative.
 */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
}

/** Return each month from `start` to `end`, inclusive. */
export function monthsBetween(start: string, end: string): string[] {
  const out: string[] = [];
  for (let m = start; m <= end; m = addMonths(m, 1)) {
    out.push(m);
  }
  return out;
}

/** Return "November 2026", or, if `short`, "Nov 2026". */
export function monthLabel(month: string, short = false): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en", {
    timeZone: "UTC",
    month: short ? "short" : "long",
    year: "numeric",
  });
}

/**
 * Return a span of months: "Sep – Nov 2026", "Nov 2025 – Jan
 * 2026", or one month's short name.
 */
export function spanLabel(start: string, end: string): string {
  if (start === end) {
    return monthLabel(start, true);
  }
  const a = monthLabel(start, true);
  const b = monthLabel(end, true);
  return start.slice(0, 4) === end.slice(0, 4) ? `${a.slice(0, -5)} – ${b}` : `${a} – ${b}`;
}

//////////////////////////////////////////////////////////////////////////
// Rules
//////////////////////////////////////////////////////////////////////////

/**
 * One rule's findings over some months, taken together: over
 * six months, the same problem is up to six findings, one a
 * month, and here one row, with what it cost in all.
 */
export interface RuleFindings {
  /** The newest of them, whose title and page stand for it. */
  latest: Finding;

  /** Its findings, oldest first. */
  findings: Finding[];

  /**
   * Minutes they were active, summed; `undefined` if none of
   * them reports it.
   */
  minutes?: number;

  /**
   * What they cost that need not have, summed; `undefined` if
   * none of them reports it.
   */
  avoidableCost?: number;
}

/**
 * Return `findings` by inspector and rule, costliest first;
 * then the longest active; then by title.
 */
export function byRule(findings: readonly Finding[]): RuleFindings[] {
  const groups = new Map<string, Finding[]>();
  for (const f of findings) {
    const key = `${f.inspector}\n${f.rule}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const rules = [...groups.values()].map((list): RuleFindings => {
    const sorted = list.toSorted((a, b) => a.month.localeCompare(b.month));
    return {
      latest: sorted[sorted.length - 1],
      findings: sorted,
      minutes: sum(sorted, (f) => f.minutes),
      avoidableCost: sum(sorted, (f) => f.avoidableCost),
    };
  });
  return rules.sort((a, b) =>
    (b.avoidableCost ?? 0) - (a.avoidableCost ?? 0)
    || (b.minutes ?? 0) - (a.minutes ?? 0)
    || a.latest.title.localeCompare(b.latest.title));
}

/**
 * Return the findings of `all` for the same rule as `f`, oldest
 * first.
 */
export function ruleHistory(all: readonly Finding[], f: Finding): Finding[] {
  return all
    .filter((x) => x.inspector === f.inspector && x.rule === f.rule)
    .sort((a, b) => a.month.localeCompare(b.month));
}

/** Totals of some findings. */
export interface Totals {
  /** What they cost that need not have, summed. */
  cost: number;

  /** Minutes they were active, summed. */
  minutes: number;

  /** How many rules found them. */
  rules: number;
}

/** Return the totals of `findings`. */
export function totals(findings: readonly Finding[]): Totals {
  return {
    cost: findings.reduce((n, f) => n + (f.avoidableCost ?? 0), 0),
    minutes: findings.reduce((n, f) => n + (f.minutes ?? 0), 0),
    rules: byRule(findings).length,
  };
}

//////////////////////////////////////////////////////////////////////////
// Formatting
//////////////////////////////////////////////////////////////////////////

/**
 * Return a cost in currency `currency`: "$1,240"; cents only
 * under ten, "$4.50", but none for nothing, "$0".
 */
export function formatCost(value: number, currency: string): string {
  try {
    const digits = Math.abs(value) < 10 && value !== 0 ? 2 : 0;
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${Math.round(value).toLocaleString("en")} ${currency}`;
  }
}

/** Return a time active: "45 min", "14 h 20 min", "1,312 h". */
export function formatMinutes(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) {
    return `${m} min`;
  }
  const h = Math.floor(m / 60);
  if (h >= 100) {
    return `${Math.round(m / 60).toLocaleString("en")} h`;
  }
  return m % 60 === 0 ? `${h} h` : `${h} h ${m % 60} min`;
}

/**
 * Return the first sentence of Markdown `md`'s first paragraph,
 * as plain text: a preview of a finding's details.
 */
export function firstSentence(md: string): string {
  const para = (md.trim().split(/\n\s*\n/)[0] ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*+]|\d+[.)]|#+|>)\s+/, ""))
    .join(" ");
  const text = para
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|\*|_|`)(.+?)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
  const end = text.search(/[.!?](\s|$)/);
  return end < 0 ? text : text.slice(0, end + 1);
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return the sum of `of` over `list`; `undefined` if none has
 * one.
 */
function sum<T>(list: readonly T[], of: (x: T) => number | undefined): number | undefined {
  const vals = list.map(of).filter((v) => v !== undefined);
  return vals.length === 0 ? undefined : vals.reduce((a, b) => a + b, 0);
}
