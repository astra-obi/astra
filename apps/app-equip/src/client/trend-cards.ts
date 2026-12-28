// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import { Chart, type RangePreset } from "@astra-obi/client/chart";
import { html } from "@astra-obi/client/dom";
import { isPickerRange, rangePicker } from "./range-picker.ts";
import { trendGroups } from "./trend-groups.ts";

//////////////////////////////////////////////////////////////////////////
// trendCards
//////////////////////////////////////////////////////////////////////////

/**
 * Return a card for each chart of the trends of the number
 * points in `points`, a chart for each unit, as `trendGroups`
 * groups them, headed by what it shows: "Temperature". The
 * first card's head has the range picker for them all, which
 * starts at the range last picked on any page. Each chart is
 * named for screen readers `name` and what it shows, such as
 * "AHU-1 temperature", and each point is labelled
 * `opts.label(p)`, if given, else by its name. Null if there
 * are no number points.
 */
export function trendCards(cx: AppContext, name: string, points: readonly Point[],
  opts: TrendCardOpts = {}): HTMLElement | null {
  const groups = trendGroups(points, MAX_SERIES, MAX_CHARTS);
  if (groups.length === 0) {
    return null;
  }
  const saved = sessionStorage.getItem(RANGE_KEY);
  const range: RangePreset = isPickerRange(saved) ? saved : "today";
  const label = opts.label;
  const charts = groups.map((g) => new Chart({
    sources: [cx.trends(g.points.map((p) => p.id))],
    range,
    tz: cx.proj().meta.tz,
    label: `${name} ${g.title.toLowerCase()}`,
    ...label === undefined ? {} : { series: Object.fromEntries(g.points.map((p) => [p.id, { label: label(p) }])) },
  }));
  const pick = (r: RangePreset) => {
    sessionStorage.setItem(RANGE_KEY, r);
    for (const c of charts) c.setRange(r);
  };
  return html`
    <section class="asset-trends" aria-label="Trends">
      ${groups.map((g, i) => html`
        <section class="asset-card">
          <header class="asset-card-head">
            <h2>${g.title}</h2>
            ${i === 0 && rangePicker(range, pick)}
          </header>
          ${charts[i].elem}
        </section>`)}
    </section>`;
}

/** Options for `trendCards`. */
export interface TrendCardOpts {
  /** Return the label of point `p` in its chart. */
  label?: (p: Point) => string;
}

/** Session key of the range last picked, kept across pages. */
const RANGE_KEY = "astra.equip.range";

/** Most charts on a page. */
const MAX_CHARTS = 6;

/** Most points in one chart. */
const MAX_SERIES = 4;
