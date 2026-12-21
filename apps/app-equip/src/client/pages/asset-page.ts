// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "@astra-obi/shared/model";
import { Chart, type RangePreset } from "@astra-obi/client/chart";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { breadcrumb } from "../breadcrumb.ts";
import { equipIcon } from "../equip-icon.ts";
import { systemPath } from "../equip-tree.ts";
import { liveVals } from "../live-vals.ts";
import { isPickerRange, rangePicker } from "../range-picker.ts";

//////////////////////////////////////////////////////////////////////////
// AssetPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of one piece of equipment: a breadcrumb of its system,
 * then its nameplate: its type's icon, its type above its name,
 * where it is and what feeds it, and its make, model, and serial
 * number; then a space for
 * its schematic, with its live values for now; then charts of
 * its points' trends, over a range picked for them all.
 */
export default class AssetPage extends Page {

  /** Find the asset; Not found if the project has none by the id. */
  override async load(): Promise<void> {
    const asset = this.cx.proj().asset(this.args.id);
    if (asset === undefined) {
      this.notFound();
    }
    this.#asset = asset;
    const saved = sessionStorage.getItem(RANGE_KEY);
    this.#range = isPickerRange(saved) ? saved : "today";
    this.setTitle(asset.name);
  }

  render(): HTMLElement {
    const asset = this.#asset!;
    return html`
      <div>
        ${this.#breadcrumb(asset)}
        <header class="nameplate">
          <div class="nameplate-icon">${icon(equipIcon(asset.type))}</div>
          <div class="nameplate-title">
            <p class="nameplate-type astra-overline">${this.#typeName(asset)}</p>
            <h1>${asset.name}</h1>
            ${this.#subtitle(asset)}
          </div>
          ${this.#fields(asset)}
        </header>
        ${this.#schematic(asset)}
        ${this.#trends(asset)}
      </div>`;
  }

  /** Return "Equipment › Chiller-1 › AHU-1 › VAV-2". */
  #breadcrumb(asset: Asset): HTMLElement {
    const cx = this.cx;
    return breadcrumb([
      { label: "Equipment", href: cx.pageUrl() },
      ...systemPath(cx.proj(), asset).map((a) => ({ label: a.name, href: cx.pageUrl(a.id) })),
      { label: asset.name },
    ]);
  }

  /** Return the name of its type: "Variable Air Volume Unit". */
  #typeName(asset: Asset): string {
    return this.cx.typeDefs().assetTypes.find((t) => t.id === asset.type)?.name ?? asset.type;
  }

  /**
   * Return where it is and what feeds it: "in Room 101 · Fed by
   * AHU-1, Boiler-1"; null if neither is known.
   */
  #subtitle(asset: Asset): HTMLElement | null {
    const cx = this.cx;
    const proj = cx.proj();
    const space = asset.parentSpaceId === undefined ? undefined : proj.space(asset.parentSpaceId);
    const feeds = asset.fedByAssetIds.flatMap((id) => proj.asset(id) ?? []);
    const links = feeds.flatMap((a, i) => [i > 0 && ", ", html`<a href="${cx.pageUrl(a.id)}">${a.name}</a>`]);
    if (space === undefined && feeds.length === 0) {
      return null;
    }
    return html`
      <p class="nameplate-sub">
        ${space && html`<span>in ${space.name}</span>`}
        ${feeds.length > 0 && html`<span>Fed by ${links}</span>`}
      </p>`;
  }

  /**
   * Return its nameplate's fields: the manufacturer, model, and
   * serial number it has; null if none.
   */
  #fields(asset: Asset): HTMLElement | null {
    const defs = this.cx.typeDefs().assetProps;
    const rows = FIELDS.filter((id) => (asset.props[id] ?? "") !== "").map((id) => html`
      <div>
        <dt class="astra-overline">${defs.find((d) => d.id === id)?.name ?? id}</dt>
        <dd>${asset.props[id]}</dd>
      </div>`);
    return rows.length === 0 ? null : html`<dl class="nameplate-fields">${rows}</dl>`;
  }

  /**
   * Return the space where the asset's schematic will go: until
   * schematics are built, a flat list of its live values, which
   * the schematic will show.
   */
  #schematic(asset: Asset): HTMLElement {
    return html`
      <section class="asset-schematic">
        <p class="asset-schematic-note astra-overline">Schematics coming soon</p>
        ${liveVals(this.cx, asset)}
      </section>`;
  }

  /**
   * Return charts of the trends of the asset's number points,
   * one chart per unit, so each has a single axis: the units
   * with the most points first. A bar above them, which sticks
   * to the top as the page scrolls, picks the range for them
   * all. Null if it has no number points.
   */
  #trends(asset: Asset): HTMLElement | null {
    const proj = this.cx.proj();
    const byUnit = Map.groupBy(
      asset.sourceIds.flatMap((id) => proj.points(id)).filter((p) => p.kind === "num"),
      (p) => p.unit ?? "",
    );
    const groups = [...byUnit.values()]
      .sort((a, b) => b.length - a.length)
      .slice(0, MAX_CHARTS);
    if (groups.length === 0) {
      return null;
    }
    this.#charts = groups.map((points: Point[]) => new Chart({
      sources: [this.cx.trends(points.slice(0, MAX_SERIES).map((p) => p.id))],
      range: this.#range,
      tz: proj.meta.tz,
      label: `${asset.name} ${points[0].unit ?? ""}`.trim(),
    }));
    return html`
      <section class="asset-trends" aria-label="Trends">
        <div class="asset-trends-bar" role="toolbar" aria-label="Trend range">
          ${rangePicker(this.#range, (r) => this.#pickRange(r))}
        </div>
        ${this.#charts.map((c) => c.elem)}
      </section>`;
  }

  /**
   * Show every chart over range `range`, and remember it for
   * the next asset shown.
   */
  #pickRange(range: RangePreset): void {
    this.#range = range;
    sessionStorage.setItem(RANGE_KEY, range);
    for (const c of this.#charts) c.setRange(range);
  }

  /** The asset shown, once loaded. */
  #asset: Asset | undefined;

  /** Time range of the charts. */
  #range: RangePreset = "today";

  /** Charts of the asset's trends. */
  #charts: Chart[] = [];
}

/** Session key of the range last picked, kept across assets. */
const RANGE_KEY = "astra.equip.range";

/** Most charts on the page. */
const MAX_CHARTS = 3;

/** Most points in one chart. */
const MAX_SERIES = 4;

/** Ids of the props a nameplate shows, in order. */
const FIELDS = ["manufacturer", "model", "serial_number"];
