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

//////////////////////////////////////////////////////////////////////////
// AssetPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of one piece of equipment: a breadcrumb of its system,
 * then its nameplate: its type's icon, its type above its name,
 * where it is and what feeds it, and its make, model, and serial
 * number; then its schematic, with every point's live value
 * under a disclosure below; then charts of the schematic's
 * points' trends, over a range picked for them all.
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
   * Return the asset's schematic, then a disclosure with the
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
      <section class="asset-schematic">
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
        <summary>${icon("chevron-right")}All points <span class="asset-points-count">${points.length}</span></summary>
      </details>`;
    elem.addEventListener("toggle", () => {
      if (elem.matches("[open]") && elem.children.length === 1) {
        elem.append(liveVals(this.cx, asset, points));
      }
    });
    return elem;
  }

  /**
   * Return charts of the trends of the number points in
   * `points`, with the points of each unit together, so each
   * chart has a single axis: the units in the order they come.
   * A unit with more points than fit one chart gets more. A bar
   * above them, which sticks to the top as the page scrolls,
   * picks the range for them all. Null if there are no number
   * points.
   */
  #trends(asset: Asset, points: readonly Point[]): HTMLElement | null {
    const proj = this.cx.proj();
    const byUnit = Map.groupBy(points.filter((p) => p.kind === "num"), (p) => p.unit ?? "");
    const groups = [...byUnit.values()]
      .flatMap((ps) => Array.from({ length: Math.ceil(ps.length / MAX_SERIES) },
        (_, i) => ps.slice(i * MAX_SERIES, (i + 1) * MAX_SERIES)))
      .slice(0, MAX_CHARTS);
    if (groups.length === 0) {
      return null;
    }
    this.#charts = groups.map((points: Point[]) => new Chart({
      sources: [this.cx.trends(points.map((p) => p.id))],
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
const MAX_CHARTS = 6;

/** Most points in one chart. */
const MAX_SERIES = 4;

/** Ids of the props a nameplate shows, in order. */
const FIELDS = ["manufacturer", "model", "serial_number"];
