// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point, PointVal } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import type { TreeItem } from "@astra-obi/client/tree";
import { sentenceCase } from "../asset-details.ts";
import { breadcrumb } from "../breadcrumb.ts";
import { cardPoints } from "../card-points.ts";
import { equipTree, treePath } from "../equip-tree.ts";
import { equipUrl, groupSlug } from "../equip-url.ts";
import { liveVals } from "../live-vals.ts";

//////////////////////////////////////////////////////////////////////////
// GroupPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of a group in the equipment tree, such as "Air",
 * "Exhaust", or "Sensors": a breadcrumb of the groups above it,
 * then its name, then a card for each item in it. An asset's
 * card has its icon, its name, a link to its page, a dot saying
 * whether it runs, its type and how many are under it, then the
 * live values of the few points its schematic would show first,
 * as `cardPoints` picks them. A group's card, such as an outside
 * air group in "Air", names what is in it.
 */
export default class GroupPage extends Page {

  /** Find the group; Not found if the tree has none by the id. */
  override async load(): Promise<void> {
    const cx = this.cx;
    const items = equipTree(cx.proj(), (id) => equipUrl(cx, id));
    const group = findGroup(items, this.args.id);
    if (group === undefined) {
      this.notFound();
    }
    this.#path = treePath(items, group.id);
    this.setTitle(group.label);
  }

  render(): HTMLElement {
    const cx = this.cx;
    const path = this.#path;
    const group = path[path.length - 1];
    return html`
      <div class="asset">
        ${breadcrumb([
          { label: "Equipment", href: cx.pageUrl() },
          ...path.slice(0, -1).map((i) => ({ label: i.label, href: i.href })),
          { label: group.label },
        ])}
        <header class="nameplate">
          <div class="nameplate-title">
            <p class="nameplate-type">${group.icon !== undefined && icon(group.icon)}Group</p>
            <h1>${group.label}</h1>
          </div>
        </header>
        <ul class="group-cards">${group.children.map((i) => this.#card(i))}</ul>
      </div>`;
  }

  /** Return the card of item `item`: an asset's, or a group's. */
  #card(item: TreeItem): HTMLElement {
    const proj = this.cx.proj();
    const asset = proj.asset(item.id);
    const under = item.children.length;
    const head = (dot: Node | null) => html`
      <div class="group-card-head">
        ${item.icon !== undefined && icon(item.icon)}
        <a class="group-card-name" href="${item.href}">${item.label}</a>
        ${dot}
      </div>`;
    if (asset === undefined) {
      return html`
        <li class="group-card">
          ${head(null)}
          <p class="group-card-type">${item.children.map((c) => c.label).join(", ")}</p>
        </li>`;
    }
    const { run, vals } = cardPoints(asset.type, asset.sourceIds.flatMap((id) => proj.points(id)));
    const type = sentenceCase(this.cx.typeDefs().assetTypes.find((t) => t.id === asset.type)?.name ?? asset.type);
    return html`
      <li class="group-card">
        ${head(run === undefined ? null : this.#dot(run))}
        <p class="group-card-type">${type}${under > 0 && ` · Feeds ${under}`}</p>
        ${vals.length > 0 && liveVals(this.cx, asset, vals)}
      </li>`;
  }

  /**
   * Return a dot saying whether point `run` says its asset runs,
   * kept live: Running, Off, Fault, Unknown with no value, or
   * Not read while its source can't be read.
   */
  #dot(run: Point): HTMLElement {
    const dot = html`<span class="group-card-dot" role="img"></span>`;
    const set = (state: string, label: string) => {
      dot.dataset.state = state;
      dot.setAttribute("aria-label", label);
      dot.title = label;
    };
    set("unknown", "Unknown");
    this.cx.watchVals(run.id.slice(0, run.id.lastIndexOf(".")),
      (vals: readonly PointVal[]) => {
        const v = vals.find((x) => x.id === run.id);
        if (v === undefined) return;
        if (v.status === "fault") set("fault", "Fault");
        else if (v.val === null || v.val === "na") set("unknown", "Unknown");
        else if (v.val === 0) set("off", "Off");
        else set("on", "Running");
      },
      { onFail: () => set("stale", "Not read") },
    );
    return dot;
  }

  /** The groups from the top down to the one shown, once loaded. */
  #path: TreeItem[] = [];
}

/**
 * Return the group in `items`, at any depth, whose id
 * `groupSlug` writes as `slug`, or undefined if none is.
 */
function findGroup(items: readonly TreeItem[], slug: string): TreeItem | undefined {
  for (const item of items) {
    if (item.group === true && groupSlug(item.id) === slug) return item;
    const found = findGroup(item.children, slug);
    if (found !== undefined) return found;
  }
  return undefined;
}
