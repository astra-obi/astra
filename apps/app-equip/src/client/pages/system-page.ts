// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { System } from "@astra-obi/shared/model";
import { systemParts } from "@astra-obi/shared/systems";
import { Page } from "@astra-obi/client/page";
import { systemSchematic } from "@astra-obi/client/schematic";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { assetCards } from "../asset-cards.ts";
import { breadcrumb } from "../breadcrumb.ts";
import { cardMore, linkLists } from "../card-more.ts";
import { equipTree, systemIcon, treePath } from "../equip-tree.ts";
import { equipUrl } from "../equip-url.ts";
import { systemPieces } from "../proj-systems.ts";
import { schematicPoints } from "../schematic-points.ts";
import { systemTypeName } from "../system-type-name.ts";
import { trendCards } from "../trend-cards.ts";

//////////////////////////////////////////////////////////////////////////
// SystemPage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of a system with no head, such as a loop of water or
 * outside air: a breadcrumb, then its type, with its icon, above
 * its name, then a card of its schematic, each asset in it a
 * link to its page; and below that, its equipment, what it
 * serves, and the systems that feed it, if any do, each shown on
 * demand. A system with no schematic, such as exhaust air, has
 * instead a card for each of its assets, as a group does. Then a
 * chart of the trends its values show, for each unit, each
 * labelled with its asset's name: for a system of water, those
 * of what makes its water and its pumps.
 */
export default class SystemPage extends Page {

  /** Find the system; Not found if there is none by the id. */
  override async load(): Promise<void> {
    const system = this.cx.proj().system(this.args.id);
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
    const path = treePath(equipTree(proj, (id) => equipUrl(cx, id)), system.id);
    const { makers, pumps } = systemParts(proj, system);
    const owner = new Map<string, string>();
    const points = (system.type === "water" ? [...makers, ...pumps] : systemPieces(proj, system)).flatMap((a) => {
      const ps = schematicPoints(a.type, a.sourceIds.flatMap((id) => proj.points(id)));
      for (const p of ps) owner.set(p.id, a.name);
      return ps;
    });
    return html`
      <div class="asset">
        ${breadcrumb([
          { label: "Equipment", href: cx.pageUrl() },
          ...path.slice(0, -1).map((i) => ({ label: i.label, href: i.href })),
          { label: system.name },
        ])}
        <header class="nameplate">
          <div class="nameplate-title">
            <p class="nameplate-type">${icon(systemIcon(proj, system))}${systemTypeName(cx, system)}</p>
            <h1>${system.name}</h1>
          </div>
        </header>
        ${this.#schematic(system) ?? assetCards(cx, path.at(-1)?.children ?? [])}
        ${trendCards(cx, system.name, points, { label: (p) => `${owner.get(p.id)} ${p.name}` })}
      </div>`;
  }

  /**
   * Return a card of the schematic of `system`, with its
   * equipment, what it serves, and what feeds it below, each
   * shown on demand; null if it has no schematic.
   */
  #schematic(system: System): HTMLElement | null {
    const cx = this.cx;
    const proj = cx.proj();
    const drawn = systemSchematic(cx, system, {
      href: (a) => equipUrl(cx, a.id),
      systemHref: (s) => equipUrl(cx, s.id),
    });
    if (drawn === null) {
      return null;
    }
    const pieces = systemPieces(proj, system);
    const { makers, pumps, serves } = systemParts(proj, system);
    const rest = pieces.filter((a) => !makers.includes(a) && !pumps.includes(a));
    const fedBy = system.fedBySystemIds.flatMap((id) => proj.system(id) ?? []);
    return html`
      <section class="asset-card asset-schematic" aria-label="${system.name}">
        ${drawn}
        ${cardMore([
          { name: "Equipment", icon: "box-multiple", count: pieces.length, make: () => linkLists(cx,
            system.type === "water" ? [
              { title: "Makes the water", assets: makers },
              { title: "Pumps", assets: pumps },
              { title: "Other", assets: rest },
            ] : [{ assets: pieces }], "No equipment") },
          { name: "Serves", icon: "arrows-split-2", count: serves.length, make: () => linkLists(cx,
            [{ assets: serves }], "It serves nothing.") },
          ...fedBy.length === 0 ? [] : [
            { name: "Fed by", icon: "arrows-join-2", count: fedBy.length, make: () => linkLists(cx,
              [{ systems: fedBy }], "Nothing feeds it.") },
          ],
        ])}
      </section>`;
  }

  /** The system shown, once loaded. */
  #system: System | undefined;
}
