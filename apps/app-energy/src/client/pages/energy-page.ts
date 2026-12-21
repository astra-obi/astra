// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point } from "@astra-obi/shared/model";
import { Chart } from "@astra-obi/client/chart";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { Page } from "@astra-obi/client/page";
import { flatten, type MeterNode, meterPoints, meterTree } from "../energy.ts";
import { meterTable, meterTiles } from "../meter-view.ts";
import { type MeterReading, readMeters } from "../readings.ts";

//////////////////////////////////////////////////////////////////////////
// EnergyPage
//////////////////////////////////////////////////////////////////////////

/**
 * The Energy home page: the project's meters, and what they
 * used today. Its header counts them; then the tiles of the
 * first main meter; then a chart of every meter's demand today,
 * one per unit; then a table of the meters, each submeter under
 * the meter feeding it, with its share of that meter's use.
 */
export default class EnergyPage extends Page {

  /**
   * Find the meters, and read what each used today; if that
   * fails, the page shows them without.
   */
  override async load(): Promise<void> {
    this.setTitle("Energy");
    this.#tree = meterTree(this.cx.proj());
    const meters = flatten(this.#tree).map((n) => n.asset);
    if (meters.length === 0) {
      return;
    }
    try {
      this.#readings = await readMeters(this.cx, meters);
    } catch (err) {
      console.error("energy: could not read the meters' trends", err);
    }
  }

  render(): HTMLElement {
    const tree = this.#tree;
    if (tree.length === 0) {
      return html`
        <div class="energy-empty">
          ${icon("bolt")}
          <h1>No meters yet</h1>
          <p>This project has no meters set up yet.</p>
        </div>`;
    }

    const all = flatten(tree);
    const main = tree[0].asset;
    const subs = all.length - tree.length;
    return html`
      <div class="energy-home">
        <header class="energy-head">
          <p class="astra-overline">Energy</p>
          <h1>${count(all.length, "meter", "meters")}</h1>
          <p class="energy-sub">
            ${count(tree.length, "main meter", "main meters")} · ${count(subs, "submeter", "submeters")}
          </p>
        </header>
        ${this.#readings === null && html`
          <p class="energy-notice">Can't read the meters' trends right now. Reload to try again.</p>`}
        <section>
          <h2 class="astra-overline">${main.name}</h2>
          ${meterTiles(this.cx, main, this.#readings?.get(main.id))}
        </section>
        ${this.#demandCharts(all)}
        <section>
          <h2 class="astra-overline">By meter</h2>
          ${meterTable(this.cx, tree, this.#readings)}
        </section>
      </div>`;
  }

  /**
   * Return charts of the demand of `meters` today, one per unit,
   * so each has a single axis, the unit with the most meters
   * first; each series named for its meter. Null if none has a
   * demand point.
   */
  #demandCharts(meters: readonly MeterNode[]): HTMLElement | null {
    const proj = this.cx.proj();
    const demands = meters.flatMap((n) => {
      const p = meterPoints(proj, n.asset).demand;
      return p === undefined ? [] : [{ point: p, name: n.asset.name }];
    });
    const byUnit = [...Map.groupBy(demands, (d) => d.point.unit ?? "").values()]
      .sort((a, b) => b.length - a.length)
      .slice(0, MAX_CHARTS);
    if (byUnit.length === 0) {
      return null;
    }
    const charts = byUnit.map((group) => {
      const shown = group.slice(0, MAX_SERIES);
      return new Chart({
        sources: [this.cx.trends(shown.map((d) => d.point.id), { interval: "15min", aggregate: "mean" })],
        range: "today",
        tz: proj.meta.tz,
        label: `Demand today ${unitOf(shown[0].point)}`.trim(),
        series: Object.fromEntries(shown.map((d) => [d.point.id, { label: d.name }])),
      });
    });
    return html`
      <section class="energy-charts">
        <h2 class="astra-overline">Demand today</h2>
        ${charts.map((c) => c.elem)}
      </section>`;
  }

  /** The meters, as a tree, once loaded. */
  #tree: MeterNode[] = [];

  /**
   * What each meter read today, by asset id, once loaded; null if
   * its trends could not be read.
   */
  #readings: Map<string, MeterReading> | null = null;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Most charts on the page. */
const MAX_CHARTS = 3;

/** Most meters in one chart. */
const MAX_SERIES = 8;

/** Return point `p`'s unit in parens, "(kW)"; empty if none. */
function unitOf(p: Point): string {
  return p.unit ? `(${p.unit})` : "";
}

/** Return "1 meter" or "12 meters". */
function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
