// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { Page } from "@astra-obi/client/page";
import { systemSchematic } from "@astra-obi/client/schematic";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import type { DerivedSystem } from "@astra-obi/shared/systems";
import { breadcrumb } from "../breadcrumb.ts";
import { assetLists, cardMore } from "../card-more.ts";
import { equipIcon } from "../equip-icon.ts";
import { equipTree, treePath } from "../equip-tree.ts";
import { equipUrl, OUTSIDE_AIR } from "../equip-url.ts";
import { schematicPoints } from "../schematic-points.ts";
import { modelSystem, outsideAir, servedBy } from "../system-group.ts";
import { trendCards } from "../trend-cards.ts";

//////////////////////////////////////////////////////////////////////////
// OutsideAirPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of outside air, the fans and heat wheels that bring
 * it to the air handlers: a breadcrumb, then its name, "Outside
 * Air", then cards. First its schematic: outside air in, through
 * each of its assets, each a link to its page, then a branch to
 * each air handler it serves; and below it, its equipment and
 * what it serves, each shown on demand. Then a chart of the
 * trends their values show, for each unit, each labelled with
 * its asset's name.
 */
export default class OutsideAirPage extends Page {

  /**
   * Find the outside air; Not found if the project has none by
   * the id.
   */
  override async load(): Promise<void> {
    const id = `${OUTSIDE_AIR}${this.args.id}`;
    const system = outsideAir(this.cx.proj()).find((s) => s.id === id);
    if (system === undefined) {
      this.notFound();
    }
    this.#system = system;
    this.setTitle(system.name);
  }

  render(): HTMLElement {
    const cx = this.cx;
    const proj = cx.proj();
    const system = this.#system!;
    const serves = servedBy(proj, system);
    const model = modelSystem(proj, system);
    const drawn = model === undefined ? null : systemSchematic(cx, model, { href: (a) => cx.pageUrl(a.id) });
    const more = cardMore([
      { name: "Equipment", icon: "box-multiple", count: system.assets.length, make: () => assetLists(cx, [{ assets: system.assets }],
        "No equipment") },
      { name: "Serves", icon: "arrows-split-2", count: serves.length, make: () => assetLists(cx, [{ assets: serves }],
        "It serves nothing.") },
    ]);
    const owner = new Map<string, string>();
    const points = system.assets.flatMap((a) => {
      const ps = schematicPoints(a.type, a.sourceIds.flatMap((id) => proj.points(id)));
      for (const p of ps) owner.set(p.id, a.name);
      return ps;
    });
    const above = treePath(equipTree(proj, (id) => equipUrl(cx, id)), system.id).slice(0, -1);
    return html`
      <div class="asset">
        ${breadcrumb([
          { label: "Equipment", href: cx.pageUrl() },
          ...above.map((i) => ({ label: i.label, href: i.href })),
          { label: system.name },
        ])}
        <header class="nameplate">
          <div class="nameplate-title">
            <p class="nameplate-type">${icon(equipIcon(system.assets[0].type))}Outside Air</p>
            <h1>${system.name}</h1>
          </div>
        </header>
        <section class="asset-card asset-schematic" aria-label="${system.name}">
          ${drawn}
          ${more}
        </section>
        ${trendCards(cx, system.name, points, { label: (p) => `${owner.get(p.id)} ${p.name}` })}
      </div>`;
  }

  /** The outside air shown, once loaded. */
  #system: DerivedSystem | undefined;
}
