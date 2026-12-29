// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { Page } from "@astra-obi/client/page";
import { outsideAirSchematic } from "@astra-obi/client/schematic";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { type OutsideAir, Systems } from "@astra-obi/shared/systems";
import { breadcrumb } from "../breadcrumb.ts";
import { assetLists, cardMore } from "../card-more.ts";
import { equipIcon } from "../equip-icon.ts";
import { equipTree, treePath } from "../equip-tree.ts";
import { equipUrl, OUTSIDE_AIR } from "../equip-url.ts";
import { schematicPoints } from "../schematic-points.ts";
import { trendCards } from "../trend-cards.ts";

//////////////////////////////////////////////////////////////////////////
// OutsideAirPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of an outside air group, the fans and heat wheels
 * that bring outside air to air handlers: a breadcrumb, then its
 * name, "Outside Air", then cards. First its schematic: outside
 * air in, through each of its assets, each a link to its page,
 * then a branch to each air handler it serves; and below it, its
 * equipment and what it serves, each shown on demand. Then a
 * chart of the trends their values show, for each unit, each
 * labelled with its asset's name.
 */
export default class OutsideAirPage extends Page {

  /**
   * Find the group; Not found if the project has none by the id.
   */
  override async load(): Promise<void> {
    const id = `${OUTSIDE_AIR}${this.args.id}`;
    const group = Systems.of(this.cx.proj()).outsideAir().find((g) => g.id === id);
    if (group === undefined) {
      this.notFound();
    }
    this.#group = group;
    this.setTitle(group.name);
  }

  render(): HTMLElement {
    const cx = this.cx;
    const proj = cx.proj();
    const group = this.#group!;
    const drawn = outsideAirSchematic(cx, group, { href: (a) => cx.pageUrl(a.id) });
    const more = cardMore([
      { name: "Equipment", icon: "box-multiple", count: group.assets.length, make: () => assetLists(cx, [{ assets: group.assets }],
        "No equipment") },
      { name: "Serves", icon: "arrows-split-2", count: group.serves.length, make: () => assetLists(cx, [{ assets: group.serves }],
        "It serves nothing.") },
    ]);
    const owner = new Map<string, string>();
    const points = group.assets.flatMap((a) => {
      const ps = schematicPoints(a.type, a.sourceIds.flatMap((id) => proj.points(id)));
      for (const p of ps) owner.set(p.id, a.name);
      return ps;
    });
    const above = treePath(equipTree(proj, (id) => equipUrl(cx, id)), group.id).slice(0, -1);
    return html`
      <div class="asset">
        ${breadcrumb([
          { label: "Equipment", href: cx.pageUrl() },
          ...above.map((i) => ({ label: i.label, href: i.href })),
          { label: group.name },
        ])}
        <header class="nameplate">
          <div class="nameplate-title">
            <p class="nameplate-type">${icon(equipIcon(group.assets[0].type))}Outside Air</p>
            <h1>${group.name}</h1>
          </div>
        </header>
        <section class="asset-card asset-schematic" aria-label="${drawn.getAttribute("aria-label")}">
          ${drawn}
          ${more}
        </section>
        ${trendCards(cx, group.name, points, { label: (p) => `${owner.get(p.id)} ${p.name}` })}
      </div>`;
  }

  /** The group shown, once loaded. */
  #group: OutsideAir | undefined;
}
