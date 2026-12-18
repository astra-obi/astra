// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "@astra-obi/shared/model";
import { Chart } from "@astra-obi/client/chart";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";
import { breadcrumb } from "../breadcrumb.ts";
import { systemPath } from "../equip-tree.ts";

//////////////////////////////////////////////////////////////////////////
// AssetPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of one piece of equipment: a breadcrumb of its system,
 * then its nameplate: its name, what and where it is, what feeds
 * it, and its make, model, and serial number; then today's
 * trends of its points.
 */
export default class AssetPage extends Page {

  /** Find the asset; Not found if the project has none by the id. */
  override async load(): Promise<void> {
    const asset = this.cx.proj().asset(this.args.id);
    if (asset === undefined) {
      this.notFound();
    }
    this.#asset = asset;
    this.setTitle(asset.name);
  }

  render(): HTMLElement {
    const asset = this.#asset!;
    return html`
      <div>
        ${this.#breadcrumb(asset)}
        <header class="nameplate">
          <div class="nameplate-title">
            <h1>${asset.name}</h1>
            ${this.#subtitle(asset)}
          </div>
          ${this.#fields(asset)}
        </header>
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

  /**
   * Return what and where it is, and what feeds it: "Variable Air
   * Volume Unit · in Room 101 · Fed by AHU-1, Boiler-1".
   */
  #subtitle(asset: Asset): HTMLElement {
    const cx = this.cx;
    const proj = cx.proj();
    const type = cx.typeDefs().assetTypes.find((t) => t.id === asset.type);
    const space = asset.parentSpaceId === undefined ? undefined : proj.space(asset.parentSpaceId);
    const feeds = asset.fedByAssetIds.flatMap((id) => proj.asset(id) ?? []);
    const links = feeds.flatMap((a, i) => [i > 0 && ", ", html`<a href="${cx.pageUrl(a.id)}">${a.name}</a>`]);
    return html`
      <p class="nameplate-sub">
        <span>${type?.name ?? asset.type}</span>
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
        <dt>${defs.find((d) => d.id === id)?.name ?? id}</dt>
        <dd>${asset.props[id]}</dd>
      </div>`);
    return rows.length === 0 ? null : html`<dl class="nameplate-fields">${rows}</dl>`;
  }

  /**
   * Return charts of today's trends for the asset's number
   * points, one chart per unit, so each has a single axis: the
   * units with the most points first. Null if it has none.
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
    const charts = groups.map((points: Point[]) => new Chart({
      sources: [this.cx.trends(points.slice(0, MAX_SERIES).map((p) => p.id))],
      range: "today",
      tz: proj.meta.tz,
      label: `${asset.name} ${points[0].unit ?? ""}`.trim(),
    }));
    return html`
      <section class="asset-trends">
        <h2>Today</h2>
        ${charts.map((c) => c.elem)}
      </section>`;
  }

  /** The asset shown, once loaded. */
  #asset: Asset | undefined;
}

/** Most charts on the page. */
const MAX_CHARTS = 3;

/** Most points in one chart. */
const MAX_SERIES = 4;

/** Ids of the props a nameplate shows, in order. */
const FIELDS = ["manufacturer", "model", "serial_number"];
