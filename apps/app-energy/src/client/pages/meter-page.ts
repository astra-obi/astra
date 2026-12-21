// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import { Chart, type RangePreset } from "@astra-obi/client/chart";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { Page } from "@astra-obi/client/page";
import { breadcrumb } from "../breadcrumb.ts";
import { flatten, isMeter, type MeterNode, meterIcon, meterPath, meterPoints, meterTree } from "../energy.ts";
import { meterTable, meterTiles } from "../meter-view.ts";
import { isPickerRange, rangePicker } from "../range-picker.ts";
import { type MeterReading, readMeters } from "../readings.ts";

//////////////////////////////////////////////////////////////////////////
// MeterPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of one meter: a breadcrumb of the meters above it;
 * its header, with what feeds it; its tiles, what it used today
 * and its peak and current demand; a chart of its demand, over
 * a range picked for it; and its submeters, if it has any, with
 * what none of them measured.
 */
export default class MeterPage extends Page {

  /**
   * Find the meter, and read what it and its submeters used
   * today; Not found if the project has no meter by the id.
   */
  override async load(): Promise<void> {
    const asset = this.cx.proj().asset(this.args.id);
    if (asset === undefined || !isMeter(asset)) {
      this.notFound();
    }
    this.setTitle(asset.name);
    this.#path = meterPath(meterTree(this.cx.proj()), asset.id);
    const saved = sessionStorage.getItem(RANGE_KEY);
    this.#range = isPickerRange(saved) ? saved : "today";
    try {
      this.#readings = await readMeters(this.cx, flatten([this.#node]).map((n) => n.asset));
    } catch (err) {
      console.error("energy: could not read the meter's trends", err);
    }
  }

  render(): HTMLElement {
    const node = this.#node;
    const asset = node.asset;
    return html`
      <div class="energy-meter">
        ${this.#breadcrumb()}
        <header class="energy-head energy-meter-head">
          <span class="energy-meter-icon">${icon(meterIcon(asset.type))}</span>
          <div>
            <p class="astra-overline">${this.#typeName(asset)}</p>
            <h1>${asset.name}</h1>
            ${this.#subtitle(asset)}
          </div>
        </header>
        ${this.#readings === null && html`
          <p class="energy-notice">Can't read this meter's trends right now. Reload to try again.</p>`}
        ${meterTiles(this.cx, asset, this.#readings?.get(asset.id))}
        ${this.#trends(asset)}
        ${node.children.length > 0 && html`
          <section>
            <h2 class="astra-overline">Submeters</h2>
            ${meterTable(this.cx, [node], this.#readings)}
          </section>`}
      </div>`;
  }

  /** The meter shown, in the meter tree. */
  get #node(): MeterNode {
    return this.#path[this.#path.length - 1];
  }

  /** Return "Energy › Main Meter › HVAC". */
  #breadcrumb(): HTMLElement {
    const cx = this.cx;
    return breadcrumb([
      { label: "Energy", href: cx.pageUrl() },
      ...this.#path.slice(0, -1).map((n) => ({ label: n.asset.name, href: cx.pageUrl(n.asset.id) })),
      { label: this.#node.asset.name },
    ]);
  }

  /** Return the name of its type: "Electrical Meter". */
  #typeName(asset: Asset): string {
    return this.cx.typeDefs().assetTypes.find((t) => t.id === asset.type)?.name ?? "Meter";
  }

  /**
   * Return where it is and what feeds it: "in Electrical Room ·
   * Fed by Main Meter", a meter feeding it a link to its page;
   * null if neither is known.
   */
  #subtitle(asset: Asset): HTMLElement | null {
    const cx = this.cx;
    const proj = cx.proj();
    const space = asset.parentSpaceId === undefined ? undefined : proj.space(asset.parentSpaceId);
    const feeds = asset.fedByAssetIds.flatMap((id) => proj.asset(id) ?? []);
    const links = feeds.flatMap((a, i) => [
      i > 0 && ", ",
      isMeter(a) ? html`<a href="${cx.pageUrl(a.id)}">${a.name}</a>` : a.name,
    ]);
    if (space === undefined && feeds.length === 0) {
      return null;
    }
    return html`
      <p class="energy-sub">
        ${space && html`<span>in ${space.name}</span>`}
        ${feeds.length > 0 && html`<span>Fed by ${links}</span>`}
      </p>`;
  }

  /**
   * Return a chart of its demand, under a toolbar that picks its
   * range; null if it has no demand point.
   */
  #trends(asset: Asset): HTMLElement | null {
    const proj = this.cx.proj();
    const demand = meterPoints(proj, asset).demand;
    if (demand === undefined) {
      return null;
    }
    const chart = new Chart({
      sources: [this.cx.trends([demand.id], { interval: "15min", aggregate: "mean" })],
      range: this.#range,
      tz: proj.meta.tz,
      label: `${asset.name} demand`,
      series: { [demand.id]: { label: "Demand", plot: "area" } },
    });
    const pick = (range: RangePreset) => {
      this.#range = range;
      sessionStorage.setItem(RANGE_KEY, range);
      chart.setRange(range);
    };
    return html`
      <section class="energy-trends" aria-label="Demand">
        <div class="energy-trends-bar" role="toolbar" aria-label="Trend range">
          ${rangePicker(this.#range, pick)}
        </div>
        ${chart.elem}
      </section>`;
  }

  /** The meters from the top down to the one shown, once loaded. */
  #path: MeterNode[] = [];

  /** Time range of the chart. */
  #range: RangePreset = "today";

  /**
   * What it and its submeters read today, by asset id, once
   * loaded; null if their trends could not be read.
   */
  #readings: Map<string, MeterReading> | null = null;
}

/** Session key of the range last picked, kept across meters. */
const RANGE_KEY = "astra.energy.range";
