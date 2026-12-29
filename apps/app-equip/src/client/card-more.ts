// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, System } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { equipIcon } from "./equip-icon.ts";
import { systemIcon } from "./equip-tree.ts";
import { equipUrl } from "./equip-url.ts";
import { byName } from "./proj-systems.ts";
import { systemTypeName } from "./system-type-name.ts";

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
// linkLists
//////////////////////////////////////////////////////////////////////////

/**
 * Return lists of systems and assets, one for each of `lists`
 * that has any, headed by its title, if any, such as "Fed by":
 * its systems by name, then its assets, each a link to its page,
 * by its icon, then the name of its type. Say `none` if every
 * list is empty.
 */
export function linkLists(cx: AppContext, lists: readonly LinkList[], none: string): HTMLElement {
  const proj = cx.proj();
  const types = cx.typeDefs().assetTypes;
  const row = (id: string, name: string, iconName: string, type: string) => html`
    <li>
      <a href="${equipUrl(cx, id)}">${icon(iconName)}${name}</a>
      <span class="asset-connections-type">${type}</span>
    </li>`;
  const shown = lists.map(({ title, systems = [], assets = [] }) => ({ title, rows: [
    ...systems.toSorted(byName).map((s) => row(s.id, s.name, systemIcon(proj, s), systemTypeName(cx, s))),
    ...assets.toSorted(byName).map((a) => row(a.id, a.name, equipIcon(a.type),
      types.find((t) => t.id === a.type)?.name ?? a.type)),
  ] })).filter((l) => l.rows.length > 0);
  return shown.length === 0 ? html`<p class="live-vals-none">${none}</p>` : html`
    <div class="asset-connections">
      ${shown.map((l) => html`
        <div class="asset-connections-group">
          ${l.title !== undefined && html`<h3>${l.title}</h3>`}
          <ul>${l.rows}</ul>
        </div>`)}
    </div>`;
}

/** A list `linkLists` shows. */
export interface LinkList {
  /** Heading of the list, "Fed by", or `undefined` for none. */
  title?: string;

  /** The systems in it, in any order, if any. */
  systems?: readonly System[];

  /** The assets in it, in any order, if any. */
  assets?: readonly Asset[];
}
