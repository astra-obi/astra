// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Finding } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { about, where } from "../about.ts";
import {
  addMonths, byRule, type FindingRange, firstSentence, formatCost, formatMinutes, isFindingRange,
  monthLabel, monthsBetween, rangeMonths, type RuleFindings, spanLabel, thisMonth, totals, type Totals,
} from "../findings.ts";
import { rangePicker } from "../range-picker.ts";

//////////////////////////////////////////////////////////////////////////
// FindingsPage
//////////////////////////////////////////////////////////////////////////

/**
 * The Findings home page: the project's findings over a range
 * of months, picked for the browser tab's session. Tiles total
 * what they cost, how long they were active, and how many rules
 * found them, each against the same number of months before;
 * then a row per rule, costliest first, linking to its newest
 * finding's page.
 */
export default class FindingsPage extends Page {

  /**
   * Read the findings of the range picked last, and of the
   * months before it.
   */
  override async load(): Promise<void> {
    const saved = sessionStorage.getItem(RANGE_KEY);
    this.#range = isFindingRange(saved) ? saved : "month";
    this.#month = thisMonth(this.cx.proj().meta.tz);
    this.#findings = await this.#read(this.#range);
    this.setTitle("Findings");
  }

  render(): HTMLElement {
    this.#span = html`<h1>${this.#spanLabel()}</h1>`;
    this.#body = html`<div class="findings-body">${this.#content()}</div>`;
    return html`
      <div class="findings">
        <header class="findings-head">
          <div>
            <p class="astra-overline">Findings</p>
            ${this.#span}
          </div>
          ${rangePicker(this.#range, (r) => void this.#pick(r))}
        </header>
        ${this.#body}
      </div>`;
  }

  /** Show range `range`, once its findings are read. */
  async #pick(range: FindingRange): Promise<void> {
    sessionStorage.setItem(RANGE_KEY, range);
    this.#range = range;
    const body = this.#body!;
    body.setAttribute("aria-busy", "true");
    const read = ++this.#reads;
    try {
      const findings = await this.#read(range);
      if (read !== this.#reads) return;
      this.#findings = findings;
      this.#span!.textContent = this.#spanLabel();
      body.replaceChildren(this.#content());
    } catch (err) {
      if (read !== this.#reads) return;
      console.error("findings: read failed", err);
      body.replaceChildren(html`<p class="findings-error">The findings could not be read. Try again.</p>`);
    } finally {
      if (read === this.#reads) body.removeAttribute("aria-busy");
    }
  }

  /**
   * Return the findings of range `range`, and of as many months
   * before it.
   */
  #read(range: FindingRange): Promise<Finding[]> {
    const { before, end } = this.#months(range);
    return this.cx.findings(before.start, end);
  }

  /** Return the months of range `range`, and as many before. */
  #months(range: FindingRange) {
    const { start, end } = rangeMonths(range, this.#month);
    const n = monthsBetween(start, end).length;
    return { start, end, n, before: { start: addMonths(start, -n), end: addMonths(start, -1) } };
  }

  /**
   * Return the months shown: "December 2026 so far", or "Oct –
   * Dec 2026".
   */
  #spanLabel(): string {
    const { start, end } = this.#months(this.#range);
    if (start !== end) {
      return spanLabel(start, end);
    }
    return start === this.#month ? `${monthLabel(start)} so far` : monthLabel(start);
  }

  /**
   * Return the tiles and the table of the range shown, or that
   * it has none.
   */
  #content(): HTMLElement {
    const { start, end, n, before } = this.#months(this.#range);
    const shown = this.#findings.filter((f) => f.month >= start && f.month <= end);
    if (shown.length === 0) {
      return html`
        <div class="findings-none">
          ${icon("circle-check")}
          <h2>No findings</h2>
          <p>Nothing was found worth fixing in these months.</p>
        </div>`;
    }
    const prior = this.#findings.filter((f) => f.month >= before.start && f.month <= before.end);
    const against = spanLabel(before.start, before.end);
    return html`
      <div>
        ${this.#tiles(totals(shown), totals(prior), against)}
        ${this.#table(byRule(shown), n > 1)}
      </div>`;
  }

  /**
   * Return the tiles: avoidable cost, time active, and findings,
   * of `now`, each against `before`, the months `against`; or,
   * if none were found then, saying so.
   */
  #tiles(now: Totals, before: Totals, against: string): HTMLElement {
    const currency = this.cx.proj().meta.currency;
    const money = (v: number) => formatCost(v, currency);
    const time = (v: number) => (v > 0 ? formatMinutes(v) : "0 h");
    // with nothing found before, there is nothing to compare
    const cmp = (a: number, b: number, show: (v: number) => string, less?: string) => before.rules === 0
      ? html`<p class="findings-delta">None found in ${against}</p>`
      : delta(a, b, show, against, less);
    const tile = (label: string, value: string, d: HTMLElement) => html`
      <div class="findings-tile">
        <p class="astra-overline">${label}</p>
        <p class="findings-tile-value">${value}</p>
        ${d}
      </div>`;
    return html`
      <div class="findings-tiles">
        ${tile("Avoidable cost", money(now.cost), cmp(now.cost, before.cost, money))}
        ${tile("Time active", time(now.minutes), cmp(now.minutes, before.minutes, time))}
        ${tile("Findings", String(now.rules), cmp(now.rules, before.rules, String, "fewer"))}
      </div>`;
  }

  /**
   * Return the table of `rules`, a row each: the finding, a
   * preview of its details, where, its months if `months`, time
   * active, and avoidable cost, with a bar for its share of the
   * costliest's.
   */
  #table(rules: readonly RuleFindings[], months: boolean): HTMLElement {
    const proj = this.cx.proj();
    const currency = proj.meta.currency;
    const top = Math.max(0, ...rules.map((r) => r.avoidableCost ?? 0));
    return html`
      <table class="findings-table">
        <thead>
          <tr>
            <th>Finding</th>
            <th>Where</th>
            ${months && html`<th>Months</th>`}
            <th class="num">Time active</th>
            <th class="num" colspan="2">Avoidable cost</th>
          </tr>
        </thead>
        <tbody>
          ${rules.map((r) => {
            const w = where(about(proj, r.findings));
            const preview = firstSentence(r.latest.details ?? "");
            const pct = top > 0 ? ((r.avoidableCost ?? 0) / top) * 100 : 0;
            return html`
              <tr>
                <td>
                  <a class="findings-title" href="${this.cx.pageUrl(r.latest.id)}">${r.latest.title}</a>
                  ${preview !== "" && html`<p class="findings-preview">${preview}</p>`}
                </td>
                <td class="findings-where">
                  ${w.names.map((n, i) => html`<span class="findings-name">${n}${i < w.names.length - 1 ? "," : ""}</span>`)}
                  ${w.more > 0 && html`<span class="findings-more"> +${w.more} more</span>`}
                </td>
                ${months && html`
                  <td class="findings-months" title="${r.findings.map((f) => monthLabel(f.month)).join(", ")}">
                    ${r.findings.length === 1 ? monthLabel(r.latest.month, true) : `${r.findings.length} months`}
                  </td>`}
                <td class="num">${r.minutes === undefined ? "–" : formatMinutes(r.minutes)}</td>
                <td class="findings-bar-cell">
                  <span class="findings-bar"><span style="width: ${pct}%"></span></span>
                </td>
                <td class="num findings-cost">${r.avoidableCost === undefined ? "–" : formatCost(r.avoidableCost, currency)}</td>
              </tr>`;
          })}
        </tbody>
      </table>`;
  }

  #range: FindingRange = "month";
  #month = "";
  #findings: Finding[] = [];
  #span: HTMLElement | undefined;
  #body: HTMLElement | undefined;
  #reads = 0;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Key of the range picked last, in session storage. */
const RANGE_KEY = "astra.findings.range";

/**
 * Return how `now` compares with `before`, the months
 * `against`, each shown by `show`: "↘ $120 less than Nov
 * 2026".
 * Less is good, so only more is in color.
 */
function delta(now: number, before: number, show: (v: number) => string, against: string, less = "less"): HTMLElement {
  const diff = now - before;
  if (diff === 0) {
    return html`<p class="findings-delta">Same as ${against}</p>`;
  }
  const up = diff > 0;
  return html`
    <p class="findings-delta ${up ? "is-more" : "is-less"}" title="${show(before)} in ${against}">
      ${icon(up ? "arrow-up-right" : "arrow-down-right")}
      ${show(Math.abs(diff))} ${up ? "more" : less} than ${against}
    </p>`;
}
