// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { equipIcon } from "./equip-icon.ts";

//////////////////////////////////////////////////////////////////////////
// cardMore
//////////////////////////////////////////////////////////////////////////

/**
 * Return the foot of a card: a row of toggles, centred, one for
 * each of `panels`, such as Connections and Points, each its
 * icon, name, and count, then a chevron that points down, or up
 * while its panel is open. They show their panel below them,
 * one at a time. A panel is only made once first shown.
 */
export function cardMore(panels: readonly MorePanel[]): HTMLElement {
  const panel = html`<div class="asset-more-panel" hidden></div>`;
  const made = new Map<string, Node>();
  const toggles = panels.map((p) => {
    const button = html`
      <button type="button" class="asset-more-toggle" aria-expanded="false">
        ${icon(p.icon)}${p.name} <span class="asset-more-count">${p.count}</span>
        <span class="asset-more-chevron">${icon("chevron-down")}</span>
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

/** A panel `cardMore` shows on demand. */
export interface MorePanel {
  /** Name of its toggle: "Points". */
  name: string;

  /** Name of its toggle's icon: "activity". */
  icon: string;

  /** Count shown on its toggle. */
  count: number;

  /** Return what it shows. */
  make: () => Node;
}

//////////////////////////////////////////////////////////////////////////
// assetLists
//////////////////////////////////////////////////////////////////////////

/**
 * Return lists of assets, one for each of `lists` that has
 * any, headed by its title, if any, such as "Fed by": each
 * asset by name, a link to its page, by its type's icon, then
 * its type's name. Say `none` if every list is empty.
 */
export function assetLists(cx: AppContext, lists: readonly AssetList[], none: string): HTMLElement {
  const types = cx.typeDefs().assetTypes;
  const typeName = (a: Asset) => types.find((t) => t.id === a.type)?.name ?? a.type;
  const shown = lists.filter((l) => l.assets.length > 0);
  return shown.length === 0 ? html`<p class="live-vals-none">${none}</p>` : html`
    <div class="asset-connections">
      ${shown.map((l) => html`
        <div class="asset-connections-group">
          ${l.title !== undefined && html`<h3>${l.title}</h3>`}
          <ul>
            ${l.assets.toSorted((a, b) => collator.compare(a.name, b.name)).map((a) => html`
              <li>
                <a href="${cx.pageUrl(a.id)}">${icon(equipIcon(a.type))}${a.name}</a>
                <span class="asset-connections-type">${typeName(a)}</span>
              </li>`)}
          </ul>
        </div>`)}
    </div>`;
}

/** A list of assets `assetLists` shows. */
export interface AssetList {
  /** Heading of the list, "Fed by", or `undefined` for none. */
  title?: string;

  /** The assets, in any order. */
  assets: readonly Asset[];
}

/** Compare names as people read them: "VAV-2" before "VAV-10". */
const collator = new Intl.Collator(undefined, { numeric: true });
