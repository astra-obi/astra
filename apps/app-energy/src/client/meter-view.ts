// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import { html } from "@astra-obi/client/dom";
import { changeOf, formatAmount, type MeterNode, meterPoints, unmetered } from "./energy.ts";
import { type MeterReading, watchDemand } from "./readings.ts";

//////////////////////////////////////////////////////////////////////////
// meterTiles
//////////////////////////////////////////////////////////////////////////

/**
 * Return the tiles of meter `asset`: what it has used today and
 * its peak demand, each beside yesterday's by this time, from
 * `reading`; and its demand now, kept live through `cx`.
 */
export function meterTiles(cx: AppContext, asset: Asset, reading: MeterReading | undefined): HTMLElement {
  const { demand, total } = meterPoints(cx.proj(), asset);
  const r = reading ?? NO_READING;
  const now = html`<span class="energy-tile-value">–</span>`;
  if (demand !== undefined) {
    watchDemand(cx, demand,
      (v) => {
        now.textContent = formatAmount(v, demand.unit, 1);
        now.classList.remove("is-stale");
      },
      () => now.classList.add("is-stale"));
  }
  return html`
    <div class="energy-tiles">
      ${tile("Used today", formatAmount(r.used, total?.unit), versus(r.used, r.usedBefore))}
      ${tile("Peak demand today", formatAmount(r.peak, demand?.unit, 1), versus(r.peak, r.peakBefore))}
      ${tile("Demand now", now, null)}
    </div>`;
}

/** Return a tile: its label, its value, and a note under it. */
function tile(label: string, value: string | HTMLElement, note: HTMLElement | null): HTMLElement {
  return html`
    <div class="energy-tile">
      <p class="astra-overline">${label}</p>
      ${typeof value === "string" ? html`<span class="energy-tile-value">${value}</span>` : value}
      ${note}
    </div>`;
}

/**
 * Return how `now` compares with `before`, yesterday by this
 * time: "↗ 12% above yesterday", "About the same as yesterday";
 * null if it can't be told.
 */
function versus(now: number | null, before: number | null): HTMLElement | null {
  const pct = changeOf(now, before);
  if (pct === null) {
    return null;
  }
  const title = "Against yesterday, by this time of day";
  if (pct === 0) {
    return html`<p class="energy-tile-note" title="${title}">About the same as yesterday</p>`;
  }
  const up = pct > 0;
  return html`
    <p class="energy-tile-note ${up ? "is-up" : "is-down"}" title="${title}">
      ${up ? "↗" : "↘"} ${Math.abs(pct)}% ${up ? "above" : "below"} yesterday
    </p>`;
}

/** A reading with nothing known. */
const NO_READING: MeterReading = { used: null, usedBefore: null, peak: null, peakBefore: null };

//////////////////////////////////////////////////////////////////////////
// meterTable
//////////////////////////////////////////////////////////////////////////

/**
 * Return a table of the meters in `tree`, each with its
 * submeters under it, indented, and a row for what none of
 * them measured: each meter's share of its parent's use, what
 * it used and its peak demand today, from `readings`, and its
 * demand now, kept live through `cx`. Each meter links to its
 * page.
 */
export function meterTable(
  cx: AppContext,
  tree: readonly MeterNode[],
  readings: ReadonlyMap<string, MeterReading> | null,
): HTMLElement {
  const proj = cx.proj();
  const rows: HTMLElement[] = [];
  const usedOf = (n: MeterNode) => readings?.get(n.asset.id)?.used ?? null;

  const walk = (n: MeterNode, depth: number, parentUsed: number | null) => {
    const { demand, total } = meterPoints(proj, n.asset);
    const r = readings?.get(n.asset.id) ?? NO_READING;
    const now = html`<td class="energy-num">–</td>`;
    if (demand !== undefined) {
      watchDemand(cx, demand,
        (v) => {
          now.textContent = formatAmount(v, demand.unit, 1);
          now.classList.remove("is-stale");
        },
        () => now.classList.add("is-stale"));
    }
    rows.push(html`
      <tr>
        <th scope="row" style="padding-left: ${depth * 1.25}rem">
          <a href="${cx.pageUrl(n.asset.id)}">${n.asset.name}</a>
        </th>
        <td>${depth === 0 ? null : share(r.used, parentUsed)}</td>
        <td class="energy-num">${formatAmount(r.used, total?.unit)}</td>
        <td class="energy-num">${formatAmount(r.peak, demand?.unit, 1)}</td>
        ${now}
      </tr>`);
    for (const c of n.children) {
      walk(c, depth + 1, r.used);
    }
    const rest = unmetered(r.used, n.children.map(usedOf));
    if (rest !== null) {
      rows.push(html`
        <tr class="energy-rest">
          <th scope="row" style="padding-left: ${(depth + 1) * 1.25}rem">Not submetered</th>
          <td>${share(rest, r.used)}</td>
          <td class="energy-num">${formatAmount(rest, total?.unit)}</td>
          <td></td>
          <td></td>
        </tr>`);
    }
  };
  for (const n of tree) {
    walk(n, 0, null);
  }

  return html`
    <table class="energy-table">
      <thead>
        <tr>
          <th scope="col">Meter</th>
          <th scope="col">Share</th>
          <th scope="col" class="energy-num">Used today</th>
          <th scope="col" class="energy-num">Peak today</th>
          <th scope="col" class="energy-num">Now</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

/**
 * Return a bar of how much `used` is of `of`, and its percent;
 * empty if either is not known. Neutral, since a share is not a
 * status.
 */
function share(used: number | null, of: number | null): HTMLElement | null {
  if (used === null || of === null || of <= 0) {
    return null;
  }
  const pct = Math.min(100, Math.round((used / of) * 100));
  return html`
    <span class="energy-share" title="${pct}% of the meter above">
      <span class="energy-share-bar"><span style="width: ${pct}%"></span></span>
      <span class="energy-share-pct">${pct}%</span>
    </span>`;
}
