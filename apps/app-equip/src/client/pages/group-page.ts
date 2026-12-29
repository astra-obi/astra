// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { type EquipItem, equipTree } from "@astra-obi/shared/equip-tree";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { assetCards } from "../asset-cards.ts";
import { breadcrumb } from "../breadcrumb.ts";
import { equipUrl } from "../equip-url.ts";

//////////////////////////////////////////////////////////////////////////
// GroupPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of a group in the equipment tree that isn't a system,
 * such as "Air" or "Sensors": a breadcrumb, then its name, then
 * a card for each item in it, as `assetCards` makes them.
 */
export default class GroupPage extends Page {

  /** Find the group; Not found if the tree has none by the id. */
  override async load(): Promise<void> {
    const cx = this.cx;
    const items = equipTree(cx.proj(), (id) => equipUrl(cx, id));
    const group = items.find((i) => i.id === this.args.id && cx.proj().entity(i.id) === undefined);
    if (group === undefined) {
      this.notFound();
    }
    this.#group = group;
    this.setTitle(group.label);
  }

  render(): HTMLElement {
    const cx = this.cx;
    const group = this.#group!;
    return html`
      <div class="asset">
        ${breadcrumb([{ label: "Equipment", href: cx.pageUrl() }, { label: group.label }])}
        <header class="nameplate">
          <div class="nameplate-title">
            <p class="nameplate-type">${icon(group.icon)}Group</p>
            <h1>${group.label}</h1>
          </div>
        </header>
        ${assetCards(cx, group.children)}
      </div>`;
  }

  /** The group shown, once loaded. */
  #group: EquipItem | undefined;
}
