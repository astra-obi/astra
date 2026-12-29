// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { schematic } from "@astra-obi/client/schematic";
import { html, placeUnder } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { Systems } from "@astra-obi/shared/systems";
import { assetDetails } from "../asset-details.ts";
import { breadcrumb } from "../breadcrumb.ts";
import { assetLists, cardMore } from "../card-more.ts";
import { drawsSchematic } from "../draws-schematic.ts";
import { equipIcon } from "../equip-icon.ts";
import { equipTree, treePath } from "../equip-tree.ts";
import { equipUrl } from "../equip-url.ts";
import { liveVals } from "../live-vals.ts";
import { schematicPoints } from "../schematic-points.ts";
import { trendCards } from "../trend-cards.ts";

//////////////////////////////////////////////////////////////////////////
// AssetPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of one piece of equipment: a breadcrumb of its system,
 * then its nameplate: its type, with its icon, above its name,
 * and where it is, its make, model, and serial number, which
 * open a popup of all its details. Then cards: its schematic,
 * with what feeds it drawn where it joins, or for an asset with
 * none, as `drawsSchematic` says, the live values a schematic
 * would show; and below it, its connections and every point's
 * live value, each shown on demand; then a chart of the trends
 * of those values for each unit, over a range picked for them
 * all.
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
        ${trendCards(this.cx, asset.name, points)}
      </div>`;
  }

  /**
   * Return a breadcrumb of what is above the asset in the
   * equipment tree, each a link to its page: "Equipment › Air ›
   * AHU-1 › VAV-2", or "Equipment › Hot Water › HWP-1".
   */
  #breadcrumb(asset: Asset): HTMLElement {
    const cx = this.cx;
    const above = treePath(equipTree(cx.proj(), (id) => equipUrl(cx, id)), asset.id).slice(0, -1);
    return breadcrumb([
      { label: "Equipment", href: cx.pageUrl() },
      ...above.map((i) => ({ label: i.label, href: i.href })),
      { label: asset.name },
    ]);
  }

  /** Return the name of its type: "Variable Air Volume Unit". */
  #typeName(asset: Asset): string {
    return this.cx.typeDefs().assetTypes.find((t) => t.id === asset.type)?.name ?? asset.type;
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
   * linked where it joins; or for an asset with none, the live
   * values of `points`, the ones a schematic would show, and for
   * one in a plant or outside air group, a link to the group's
   * page. Then its connections and the live value of each of its
   * points, each shown on demand.
   */
  #schematic(asset: Asset, points: readonly Point[]): HTMLElement {
    const cx = this.cx;
    const proj = cx.proj();
    const drawn = drawsSchematic(proj, asset)
      ? schematic(cx, asset, { href: (a) => cx.pageUrl(a.id), groupHref: (g) => equipUrl(cx, g.id) })
      : null;
    const group = Systems.of(proj).groupOf(asset);
    const groupIcon = group === undefined ? undefined
      : "makers" in group ? equipIcon(group.makers[0]?.type ?? "mech.pump") : equipIcon(group.assets[0].type);
    const all = asset.sourceIds.flatMap((id) => proj.points(id))
      .sort((a, b) => collator.compare(a.name, b.name));
    const feeds = proj.assets().filter((a) => a.fedByAssetIds.includes(asset.id)).toArray();
    const fedBy = asset.fedByAssetIds.flatMap((id) => proj.asset(id) ?? []);
    const more = cardMore([
      { name: "Connections", icon: "arrows-exchange", count: fedBy.length + feeds.length, make: () => assetLists(cx,
        [{ title: "Fed by", assets: fedBy }, { title: "Feeds", assets: feeds }],
        "Nothing feeds this, and it feeds nothing.") },
      { name: "Points", icon: "activity", count: all.length, make: () => liveVals(cx, asset, all) },
    ]);
    return html`
      <section class="asset-card asset-schematic" aria-label="${drawn?.getAttribute("aria-label") ?? "Values"}">
        ${group !== undefined && html`
          <p class="asset-part-of">
            ${icon(groupIcon!)}
            Part of <a href="${equipUrl(cx, group.id)}">${group.name}</a>
          </p>`}
        ${drawn ?? liveVals(cx, asset, points)}
        ${more}
      </section>`;
  }

  /** The asset shown, once loaded. */
  #asset: Asset | undefined;
}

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

/** Compare names as people read them: "VAV-2" before "VAV-10". */
const collator = new Intl.Collator(undefined, { numeric: true });
