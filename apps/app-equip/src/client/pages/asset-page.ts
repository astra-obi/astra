// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "@astra-obi/shared/model";
import { Chart, type RangePreset } from "@astra-obi/client/chart";
import { Page } from "@astra-obi/client/page";
import { schematic } from "@astra-obi/client/schematic";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { breadcrumb } from "../breadcrumb.ts";
import { equipIcon } from "../equip-icon.ts";
import { systemPath } from "../equip-tree.ts";
import { liveVals } from "../live-vals.ts";
import { isPickerRange, rangePicker } from "../range-picker.ts";
import { schematicPoints } from "../schematic-points.ts";
import { trendGroups, type TrendGroup } from "../trend-groups.ts";

//////////////////////////////////////////////////////////////////////////
// AssetPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of one piece of equipment: a breadcrumb of its system,
 * then its nameplate: its type, with its icon, above its name,
 * and where it is, its make, model, and serial number. Then
 * cards: its schematic, under what feeds it, with every point's
 * live value under a disclosure; then a chart of the trends of
 * the schematic's points for each unit, over a range picked for
 * them all.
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
    const proj = this.cx.proj();
    const points = schematicPoints(asset.type, asset.sourceIds.flatMap((id) => proj.points(id)));
    return html`
      <div class="asset">
        ${this.#breadcrumb(asset)}
        <header class="nameplate">
          <div class="nameplate-title">
            <p class="nameplate-type">${icon(equipIcon(asset.type))}${this.#typeName(asset)}</p>
            <h1>${asset.name}</h1>
          </div>
          ${this.#fields(asset)}
        </header>
        ${this.#schematic(asset, points)}
        ${this.#trends(asset, points)}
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

  /**
   * Return the name of its type, in sentence case: "Variable air
   * volume unit". A word in capitals, such as "VAV", stays so.
   */
  #typeName(asset: Asset): string {
    const name = this.cx.typeDefs().assetTypes.find((t) => t.id === asset.type)?.name ?? asset.type;
    return name.replace(/ ([A-Z][a-z]+)\b/g, (_, word: string) => ` ${word.toLowerCase()}`);
  }

  /**
   * Return its nameplate's fields, each captioned with an icon:
   * the space it is in, then the manufacturer, model, and serial
   * number it has; null if none.
   */
  #fields(asset: Asset): HTMLElement | null {
    const proj = this.cx.proj();
    const defs = this.cx.typeDefs().assetProps;
    const space = asset.parentSpaceId === undefined ? undefined : proj.space(asset.parentSpaceId);
    const fields = [
      ...space === undefined ? [] : [["map-pin", "Located in", space.name]],
      ...Object.entries(FIELDS).filter(([id]) => (asset.props[id] ?? "") !== "")
        .map(([id, iconName]) => [iconName, defs.find((d) => d.id === id)?.name ?? id, asset.props[id]]),
    ];
    const rows = fields.map(([iconName, name, val]) => html`
      <div>
        <dt>${icon(iconName)}${name}</dt>
        <dd>${val}</dd>
      </div>`);
    return rows.length === 0 ? null : html`<dl class="nameplate-fields">${rows}</dl>`;
  }

  /**
   * Return what feeds it, each a link to its page: "Fed by
   * AHU-1 · Boiler-1"; null if nothing does.
   */
  #fedBy(asset: Asset): HTMLElement | null {
    const cx = this.cx;
    const proj = cx.proj();
    const feeds = asset.fedByAssetIds.flatMap((id) => proj.asset(id) ?? []);
    const links = feeds.flatMap((a, i) => [i > 0 && html`<span class="asset-card-sep">·</span>`, html`<a href="${cx.pageUrl(a.id)}">${a.name}</a>`]);
    return feeds.length === 0 ? null : html`<p class="asset-card-sub">Fed by ${links}</p>`;
  }

  /**
   * Return a card of the asset's schematic, headed by what it
   * shows and what feeds the asset, then a disclosure with the
   * live value of each of its points. A type with no schematic
   * yet gets an empty stage saying one is coming, with the live
   * values of `points`, the ones its schematic will show.
   */
  #schematic(asset: Asset, points: readonly Point[]): HTMLElement {
    const drawn = schematic(this.cx, asset);
    const stage = drawn ?? html`
      <div class="asset-schematic-stage">
        <div class="asset-schematic-icon">${icon(equipIcon(asset.type))}</div>
        <p class="astra-overline">Schematics coming soon</p>
      </div>`;
    return html`
      <section class="asset-card asset-schematic">
        <header class="asset-card-head">
          <div>
            <h2>${drawn?.getAttribute("aria-label") ?? "Equipment"}</h2>
            ${this.#fedBy(asset)}
          </div>
        </header>
        ${stage}
        ${drawn === null && liveVals(this.cx, asset, points)}
        ${this.#allPoints(asset)}
      </section>`;
  }

  /**
   * Return a disclosure, closed at first, listing every point of
   * the asset with its live value. Its values are only watched
   * once it is opened.
   */
  #allPoints(asset: Asset): HTMLElement {
    const proj = this.cx.proj();
    const points = asset.sourceIds.flatMap((id) => proj.points(id));
    const elem = html`
      <details class="asset-points">
        <summary>${icon("chevron-right")}Points <span class="asset-points-count">${points.length}</span></summary>
      </details>`;
    elem.addEventListener("toggle", () => {
      if (elem.matches("[open]") && elem.children.length === 1) {
        elem.append(liveVals(this.cx, asset, points));
      }
    });
    return elem;
  }

  /**
   * Return a card for each chart of the trends of the number
   * points in `points`, a chart for each unit, headed by what
   * it shows: "Temperature". The first card's head has the
   * range picker for them all. Null if there are no number
   * points.
   */
  #trends(asset: Asset, points: readonly Point[]): HTMLElement | null {
    const groups = trendGroups(points, MAX_SERIES, MAX_CHARTS);
    if (groups.length === 0) {
      return null;
    }
    this.#charts = groups.map((g) => this.#chart(asset, g));
    return html`
      <section class="asset-trends" aria-label="Trends">
        ${groups.map((g, i) => html`
          <section class="asset-card">
            <header class="asset-card-head">
              <h2>${g.title}</h2>
              ${i === 0 && rangePicker(this.#range, (r) => this.#pickRange(r))}
            </header>
            ${this.#charts[i].elem}
          </section>`)}
      </section>`;
  }

  /** Return a chart of the trends of `group`'s points. */
  #chart(asset: Asset, group: TrendGroup): Chart {
    return new Chart({
      sources: [this.cx.trends(group.points.map((p) => p.id))],
      range: this.#range,
      tz: this.cx.proj().meta.tz,
      label: `${asset.name} ${group.title.toLowerCase()}`,
    });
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
const MAX_CHARTS = 6;

/** Most points in one chart. */
const MAX_SERIES = 4;

/**
 * Ids of the props a nameplate shows, in order, each with the
 * icon of its caption.
 */
const FIELDS: Record<string, string> = {
  manufacturer: "building-factory-2",
  model: "barcode",
  serial_number: "hash",
};
