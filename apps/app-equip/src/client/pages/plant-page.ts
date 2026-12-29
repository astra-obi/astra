// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { Page } from "@astra-obi/client/page";
import { systemSchematic } from "@astra-obi/client/schematic";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { type Plant, Systems } from "@astra-obi/shared/systems";
import { breadcrumb } from "../breadcrumb.ts";
import { assetLists, cardMore } from "../card-more.ts";
import { equipIcon } from "../equip-icon.ts";
import { PLANT } from "../equip-url.ts";
import { schematicPoints } from "../schematic-points.ts";
import { modelSystem, servedBy } from "../system-group.ts";
import { trendCards } from "../trend-cards.ts";

//////////////////////////////////////////////////////////////////////////
// PlantPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of a plant, one loop of water: a breadcrumb, then its
 * name, "Hot Water", then cards. First its schematic: what makes
 * its water, then its pumps, each a link to its page, along the
 * supply to what it serves; and below it, its equipment and what
 * it serves, each shown on demand. Then a chart of the trends
 * the schematics of what makes its water and its pumps show,
 * for each unit, each labelled with its asset's name.
 */
export default class PlantPage extends Page {

  /** Find the plant; Not found if the project has none by the id. */
  override async load(): Promise<void> {
    const id = `${PLANT}${this.args.id}`;
    const plant = Systems.of(this.cx.proj()).plants().find((p) => p.id === id);
    if (plant === undefined) {
      this.notFound();
    }
    this.#plant = plant;
    this.setTitle(plant.name);
  }

  render(): HTMLElement {
    const cx = this.cx;
    const proj = cx.proj();
    const plant = this.#plant!;
    const { assets } = plant;
    const serves = servedBy(proj, plant);
    const model = modelSystem(proj, plant);
    const drawn = model === undefined ? null : systemSchematic(cx, model, { href: (a) => cx.pageUrl(a.id) });
    const more = cardMore([
      { name: "Equipment", icon: "box-multiple", count: assets.length, make: () => assetLists(cx, [
        { title: "Makes the water", assets: plant.makers },
        { title: "Pumps", assets: plant.pumps },
        { title: "Terminals", assets: plant.terminals },
      ], "No equipment") },
      { name: "Serves", icon: "arrows-split-2", count: serves.length, make: () => assetLists(cx, [{ assets: serves }],
        "It serves nothing.") },
    ]);
    const owner = new Map<string, string>();
    const points = [...plant.makers, ...plant.pumps].flatMap((a) => {
      const ps = schematicPoints(a.type, a.sourceIds.flatMap((id) => proj.points(id)));
      for (const p of ps) owner.set(p.id, a.name);
      return ps;
    });
    return html`
      <div class="asset">
        ${breadcrumb([{ label: "Equipment", href: cx.pageUrl() }, { label: plant.name }])}
        <header class="nameplate">
          <div class="nameplate-title">
            <p class="nameplate-type">${icon(equipIcon(assets[0].type))}Plant</p>
            <h1>${plant.name}</h1>
          </div>
        </header>
        <section class="asset-card asset-schematic" aria-label="${plant.name}">
          ${drawn}
          ${more}
        </section>
        ${trendCards(cx, plant.name, points, { label: (p) => `${owner.get(p.id)} ${p.name}` })}
      </div>`;
  }

  /** The plant shown, once loaded. */
  #plant: Plant | undefined;
}
