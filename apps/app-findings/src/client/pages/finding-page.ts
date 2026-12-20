// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Finding } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";
import { about, type About, where } from "../about.ts";
import { breadcrumb } from "../breadcrumb.ts";
import {
  addMonths, formatCost, formatMinutes, monthLabel, monthsBetween, ruleHistory, thisMonth,
} from "../findings.ts";
import { markdown } from "../markdown.ts";

//////////////////////////////////////////////////////////////////////////
// FindingPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of one finding: its month, inspector, and title,
 * where it is, and what it cost; what was found and what to do;
 * its rule month by month over the last 12 months, to see if it
 * is getting better; and everything it is about.
 *
 * Charts of its equipment over its month come later.
 */
export default class FindingPage extends Page {

  /**
   * Read the last 12 months of findings, for this one and its
   * rule's history; Not found if none has the id.
   */
  override async load(): Promise<void> {
    this.#month = thisMonth(this.cx.proj().meta.tz);
    this.#all = await this.cx.findings(addMonths(this.#month, -11), this.#month);
    const f = this.#all.find((x) => x.id === this.args.id);
    if (f === undefined) {
      this.notFound();
    }
    this.#finding = f;
    this.setTitle(f.title);
  }

  render(): HTMLElement {
    const f = this.#finding!;
    const a = about(this.cx.proj(), [f]);
    const w = where(a);
    const currency = this.cx.proj().meta.currency;
    return html`
      <div class="finding">
        ${breadcrumb([{ label: "Findings", href: this.cx.pageUrl() }, { label: f.title }])}
        <header class="finding-head">
          <div class="finding-title">
            <p class="astra-overline">${monthLabel(f.month)} · Found by ${f.inspector}</p>
            <h1>${f.title}</h1>
            ${w.names.length > 0 && html`
              <p class="finding-where">
                ${w.names.join(", ")}${w.more > 0 && html`<span> +${w.more} more</span>`}
              </p>`}
          </div>
          <dl class="finding-facts">
            <div>
              <dt class="astra-overline">Avoidable cost</dt>
              <dd class="finding-cost">${f.avoidableCost === undefined ? "–" : formatCost(f.avoidableCost, currency)}</dd>
            </div>
            <div>
              <dt class="astra-overline">Time active</dt>
              <dd>${f.minutes === undefined ? "–" : formatMinutes(f.minutes)}</dd>
            </div>
          </dl>
        </header>
        <div class="finding-grid">
          <section class="finding-card">
            <h2 class="astra-overline">What was found</h2>
            <div class="finding-md">
              ${f.details === undefined ? html`<p class="finding-none">No details reported.</p>` : markdown(f.details)}
            </div>
            ${f.recommendation !== undefined && html`
              <div class="finding-rec">
                <h2 class="astra-overline">What to do</h2>
                <div class="finding-md">${markdown(f.recommendation)}</div>
              </div>`}
          </section>
          ${this.#history(f)}
        </div>
        ${aboutList(a)}
      </div>`;
  }

  /**
   * Return the rule month by month over the last 12 months: a
   * column a month for what it cost, this finding's month
   * marked, each other month found a link to its finding; then
   * a row a month it was found, newest first.
   */
  #history(f: Finding): HTMLElement {
    const currency = this.cx.proj().meta.currency;
    const found = new Map(ruleHistory(this.#all, f).map((x) => [x.month, x]));
    const months = monthsBetween(addMonths(this.#month, -11), this.#month);
    const top = Math.max(0, ...[...found.values()].map((x) => x.avoidableCost ?? 0));
    const cost = (x: Finding) => (x.avoidableCost === undefined ? "–" : formatCost(x.avoidableCost, currency));
    const columns = months.map((m) => {
      const x = found.get(m);
      const label = monthLabel(m, true);
      if (x === undefined) {
        return html`<span class="finding-col" title="${label}: not found"><span class="finding-col-none"></span></span>`;
      }
      const pct = top > 0 ? Math.max(8, ((x.avoidableCost ?? 0) / top) * 100) : 100;
      const bar = html`<span class="finding-col-bar" style="height: ${pct}%"></span>`;
      const tip = `${label}: ${cost(x)}`;
      return x.id === f.id
        ? html`<span class="finding-col is-this" title="${tip}">${bar}</span>`
        : html`<a class="finding-col" href="${this.cx.pageUrl(x.id)}" title="${tip}">${bar}</a>`;
    });
    const rows = [...found.values()].reverse().map((x) => html`
      <tr class="${x.id === f.id ? "is-this" : ""}">
        <td>${x.id === f.id ? monthLabel(x.month) : html`<a href="${this.cx.pageUrl(x.id)}">${monthLabel(x.month)}</a>`}</td>
        <td class="num">${x.minutes === undefined ? "–" : formatMinutes(x.minutes)}</td>
        <td class="num">${cost(x)}</td>
      </tr>`);
    return html`
      <section class="finding-card">
        <h2 class="astra-overline">Last 12 months</h2>
        <div class="finding-cols">${columns}</div>
        <div class="finding-cols-axis">
          <span>${monthLabel(months[0], true)}</span>
          <span>${monthLabel(months[months.length - 1], true)}</span>
        </div>
        <table class="finding-history">
          <thead>
            <tr><th>Month</th><th class="num">Time active</th><th class="num">Avoidable cost</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </section>`;
  }

  #month = "";
  #all: Finding[] = [];
  #finding: Finding | undefined;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return everything `a` names, by kind: "Equipment (2): AHU-1,
 * AHU-2"; null if it names nothing.
 */
function aboutList(a: About): HTMLElement | null {
  const kinds: [string, string[]][] = [
    ["Equipment", a.assets],
    ["Spaces", a.spaces],
    ["Zones", a.zones],
    ["Sources", a.sources],
  ];
  const named = kinds.filter(([, names]) => names.length > 0);
  if (named.length === 0) {
    return null;
  }
  return html`
    <section class="finding-about">
      <h2 class="astra-overline">About</h2>
      <dl>
        ${named.flatMap(([label, names]) => [
          html`<dt>${label} <span>${names.length}</span></dt>`,
          html`<dd>${names.join(", ")}</dd>`,
        ])}
      </dl>
    </section>`;
}
