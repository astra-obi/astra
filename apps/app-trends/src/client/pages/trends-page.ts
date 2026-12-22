// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "@astra-obi/shared/model";
import { Chart, type RangePreset } from "@astra-obi/client/chart";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { chartGroups } from "../chart-groups.ts";
import { Picked } from "../picked.ts";
import { assetPoints } from "../point-tree.ts";
import { isPickerRange, rangePicker } from "../range-picker.ts";

//////////////////////////////////////////////////////////////////////////
// TrendsPage
//////////////////////////////////////////////////////////////////////////

/**
 * The Trends page: charts of the trends of the points picked in
 * the sidebar, one chart per unit, so each has a single axis,
 * of up to 8 points; on/off points share one, as do state
 * points. A bar above them, which sticks to the top as the
 * page scrolls, picks the range for them all, counts the
 * points, and clears them. The charts follow the points as
 * they are picked.
 */
export default class TrendsPage extends Page {

  /** Read the points picked, and the range last picked. */
  override async load(): Promise<void> {
    const proj = this.cx.proj();
    this.#picked = Picked.of(proj);
    for (const a of proj.assets()) {
      for (const p of assetPoints(proj, a)) {
        this.#points.set(p.id, { point: p, asset: a });
      }
    }
    const saved = sessionStorage.getItem(RANGE_KEY);
    this.#range = isPickerRange(saved) ? saved : "today";
  }

  render(): HTMLElement {
    const elem = html`<div class="trends"></div>`;
    this.#elem = elem;
    this.#show();
    this.#picked!.watch(elem, () => this.#show());
    return elem;
  }

  /**
   * Show the points picked: the bar and their charts, keeping
   * those whose points are the same; or a note on picking some
   * if none are.
   */
  #show(): void {
    const picked = this.#picked!;
    const points = picked.ids.flatMap((id) => this.#points.get(id)?.point ?? []);
    if (points.length === 0) {
      this.#charts.clear();
      this.#elem!.replaceChildren(html`
        <div class="trends-empty">
          ${icon("chart-line")}
          <h1>No points picked</h1>
          <p>Check points in the sidebar to chart their trends.</p>
        </div>`);
      return;
    }

    const charts = new Map<string, Chart>();
    for (const group of chartGroups(points, MAX_SERIES)) {
      const ids = group.map((p) => p.id);
      const key = ids.join(",");
      charts.set(key, this.#charts.get(key) ?? this.#chart(group));
    }
    this.#charts = charts;

    const clear = html`<button type="button" class="trends-clear">Clear</button>`;
    clear.addEventListener("click", () => picked.clear());
    this.#elem!.replaceChildren(html`
      <div class="trends-bar" role="toolbar" aria-label="Trends">
        ${rangePicker(this.#range, (r) => this.#pickRange(r))}
        <span class="trends-count ${picked.isFull && "is-full"}"
          title="${picked.isFull && "Uncheck a point to add another"}">
          ${points.length} ${points.length === 1 ? "point" : "points"}
        </span>
        ${clear}
      </div>`,
      ...[...charts.values()].map((c) => c.elem));
  }

  /**
   * Return a chart of `points`, which share a unit, each named
   * by its asset and its name: "AHU-1 · Supply Air Temp".
   */
  #chart(points: readonly Point[]): Chart {
    const labels = Object.fromEntries(points.map((p) => {
      const asset = this.#points.get(p.id)?.asset;
      return [p.id, { label: asset === undefined ? p.name : `${asset.name} · ${p.name}` }];
    }));
    return new Chart({
      sources: [this.cx.trends(points.map((p) => p.id))],
      range: this.#range,
      tz: this.cx.proj().meta.tz,
      label: points.map((p) => labels[p.id].label).join(", "),
      series: labels,
    });
  }

  /**
   * Show every chart over range `range`, and remember it for
   * next time.
   */
  #pickRange(range: RangePreset): void {
    this.#range = range;
    sessionStorage.setItem(RANGE_KEY, range);
    for (const c of this.#charts.values()) c.setRange(range);
  }

  /** The page's element, once rendered. */
  #elem: HTMLElement | undefined;

  /** The points picked, once loaded. */
  #picked: Picked | undefined;

  /** Every point of an asset, with its asset, by id. */
  readonly #points = new Map<string, { point: Point; asset: Asset }>();

  /** Time range of the charts. */
  #range: RangePreset = "today";

  /** Charts shown, by the ids of their points, joined by ",". */
  #charts = new Map<string, Chart>();
}

/** Session key of the range last picked. */
const RANGE_KEY = "astra.trends.range";

/** Most points in one chart: one per chart color. */
const MAX_SERIES = 8;
