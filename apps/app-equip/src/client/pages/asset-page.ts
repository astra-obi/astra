// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "@astra-obi/shared/model";
import { Chart, type RangePreset } from "@astra-obi/client/chart";
import { Page } from "@astra-obi/client/page";
import { schematic } from "@astra-obi/client/schematic";
import { html, placeUnder } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { Systems } from "@astra-obi/shared/systems";
import { assetDetails, sentenceCase } from "../asset-details.ts";
import { breadcrumb } from "../breadcrumb.ts";
import { equipIcon } from "../equip-icon.ts";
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
 * and where it is, its make, model, and serial number, which
 * open a popup of all its details. Then cards: its schematic,
 * with what feeds it drawn where it joins, and below it, its
 * connections and every point's live value, each shown on
 * demand; then a chart of the trends of the schematic's points
 * for each unit, over a range picked for them all.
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
          ${this.#details(asset)}
        </header>
        ${this.#schematic(asset, points)}
        ${this.#trends(asset, points)}
      </div>`;
  }

  /**
   * Return "Equipment › AHU-1 › VAV-2", or for an asset in a
   * plant or outside air group, "Equipment › Hot water › HWP-1".
   */
  #breadcrumb(asset: Asset): HTMLElement {
    const cx = this.cx;
    const systems = Systems.of(cx.proj());
    const group = systems.groupOf(asset);
    return breadcrumb([
      { label: "Equipment", href: cx.pageUrl() },
      ...group === undefined
        ? systems.path(asset).map((a) => ({ label: a.name, href: cx.pageUrl(a.id) }))
        : [{ label: group.name }],
      { label: asset.name },
    ]);
  }

  /**
   * Return the name of its type, in sentence case: "Variable air
   * volume unit".
   */
  #typeName(asset: Asset): string {
    return sentenceCase(this.cx.typeDefs().assetTypes.find((t) => t.id === asset.type)?.name ?? asset.type);
  }

  /**
   * Return its nameplate's fields, a button opening a popup of
   * all its details: `assetDetails`. Each field is its value
   * after an icon, with its caption only for screen readers:
   * where it is, then the manufacturer, model, and serial number
   * it has, or "Details" if it has none of them. Null if it has
   * no details.
   */
  #details(asset: Asset): HTMLElement | null {
    const details = assetDetails(this.cx.proj(), this.cx.typeDefs().assetProps, asset);
    if (details.length === 0) {
      return null;
    }
    const fields = Object.entries(FIELDS).flatMap(([id, iconName]) => {
      const d = details.find((d) => d.id === id);
      return d === undefined ? [] : [html`
        <span class="nameplate-field">
          ${icon(iconName)}<span class="nameplate-caption">${d.name}: </span>${d.val}
        </span>`];
    });
    const button = html`
      <button type="button" class="nameplate-details" popovertarget="asset-details">
        <span class="nameplate-fields">
          ${fields.length === 0 ? html`<span class="nameplate-field">Details</span>` : fields}
        </span>
        ${icon("chevron-down")}
      </button>`;
    const popup = html`
      <div id="asset-details" class="equip-popup asset-details" popover>
        <dl>${details.map((d) => html`<div><dt>${d.name}</dt><dd>${d.val}</dd></div>`)}</dl>
      </div>`;
    placeUnder(popup, button, "right");
    return html`<div>${button}${popup}</div>`;
  }

  /**
   * Return a card of the asset's schematic, with what feeds it
   * linked where it joins, then its connections and the live
   * value of each of its points, each shown on demand. A type
   * with no schematic yet gets an empty stage saying one is
   * coming, with the live values of `points`, the ones its
   * schematic will show.
   */
  #schematic(asset: Asset, points: readonly Point[]): HTMLElement {
    const cx = this.cx;
    const drawn = schematic(cx, asset, { href: (a) => cx.pageUrl(a.id) });
    const stage = drawn ?? html`
      <div class="asset-schematic-stage">
        <div class="asset-schematic-icon">${icon(equipIcon(asset.type))}</div>
        <p class="astra-overline">Schematics coming soon</p>
      </div>`;
    return html`
      <section class="asset-card asset-schematic" aria-label="${drawn?.getAttribute("aria-label") ?? "Equipment"}">
        ${stage}
        ${drawn === null && liveVals(cx, asset, points)}
        ${this.#more(asset)}
      </section>`;
  }

  /**
   * Return a row of toggles, Connections and Points, each with
   * its count, which show their list below them, one at a time.
   * Points' live values are only watched once shown.
   */
  #more(asset: Asset): HTMLElement {
    const proj = this.cx.proj();
    const points = asset.sourceIds.flatMap((id) => proj.points(id));
    const feeds = proj.assets().filter((a) => a.fedByAssetIds.includes(asset.id)).toArray();
    const fedBy = asset.fedByAssetIds.flatMap((id) => proj.asset(id) ?? []);
    const panels = [
      { name: "Connections", count: fedBy.length + feeds.length, make: () => this.#connections(fedBy, feeds) },
      { name: "Points", count: points.length, make: () => liveVals(this.cx, asset, points) },
    ];
    const panel = html`<div class="asset-more-panel" hidden></div>`;
    const made = new Map<string, Node>();
    const toggles = panels.map((p) => {
      const button = html`
        <button type="button" class="asset-more-toggle" aria-expanded="false">
          ${icon("chevron-right")}${p.name} <span class="asset-more-count">${p.count}</span>
        </button>` as HTMLButtonElement;
      button.addEventListener("click", () => {
        const open = button.getAttribute("aria-expanded") !== "true";
        for (const b of toggles) b.setAttribute("aria-expanded", "false");
        button.setAttribute("aria-expanded", String(open));
        if (!made.has(p.name)) made.set(p.name, p.make());
        panel.replaceChildren(...open ? [made.get(p.name)!] : []);
        panel.hidden = !open;
      });
      return button;
    });
    return html`
      <div class="asset-more">
        <div class="asset-more-toggles">${toggles}</div>
        ${panel}
      </div>`;
  }

  /**
   * Return the lists of what feeds the asset, `fedBy`, and what
   * it feeds, `feeds`, each a link to its page, by its type's
   * icon.
   */
  #connections(fedBy: readonly Asset[], feeds: readonly Asset[]): HTMLElement {
    const group = (title: string, assets: readonly Asset[]) => assets.length === 0 ? null : html`
      <div class="asset-connections-group">
        <h3>${title}</h3>
        <ul>
          ${assets.map((a) => html`
            <li>
              <a href="${this.cx.pageUrl(a.id)}">${icon(equipIcon(a.type))}${a.name}</a>
              <span class="asset-connections-type">${this.#typeName(a)}</span>
            </li>`)}
        </ul>
      </div>`;
    return fedBy.length + feeds.length === 0
      ? html`<p class="live-vals-none">Nothing feeds this, and it feeds nothing.</p>`
      : html`<div class="asset-connections">${group("Fed by", fedBy)}${group("Feeds", feeds)}</div>`;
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
 * Ids of the details a nameplate shows, in order, each with its
 * icon.
 */
const FIELDS: Record<string, string> = {
  location: "map-pin",
  manufacturer: "building-factory-2",
  model: "barcode",
  serial_number: "hash",
};
