// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { html, placeUnder } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import type { TreeItem } from "@astra-obi/client/tree";
import { Systems } from "@astra-obi/shared/systems";
import { equipIcon, equipKind, type EquipKind } from "../equip-icon.ts";
import { equipTree } from "../equip-tree.ts";
import { equipUrl } from "../equip-url.ts";

//////////////////////////////////////////////////////////////////////////
// EquipPage
//////////////////////////////////////////////////////////////////////////

/**
 * The Equipment home page: an overview of the project's
 * equipment. Its header counts it, over a bar of its mix by
 * kind; a tile per kind counts that kind and opens a popup
 * listing it by type, with a link to each; then each outside
 * air group, each system, from its top, and each plant, with the
 * kinds of equipment it is made of.
 *
 * It will grow into an overview of what needs attention.
 */
export default class EquipPage extends Page {

  render(): HTMLElement {
    const assets = [...this.cx.proj().assets()];
    if (assets.length === 0) {
      return html`
        <div class="equip-empty">
          ${icon("air-conditioning")}
          <h1>No equipment yet</h1>
          <p>This project has no equipment set up yet.</p>
        </div>`;
    }

    const kinds = byKind(assets);
    const systems = equipTree(this.cx.proj(), (id) => this.cx.pageUrl(id))
      .flatMap((item) => item.children).filter((item) => item.group !== true && item.children.length > 0);
    const air = Systems.of(this.cx.proj()).outsideAir();
    const plants = Systems.of(this.cx.proj()).plants();
    const total = systems.length + air.length + plants.length;
    return html`
      <div class="equip-home">
        <header class="equip-home-head">
          <p class="astra-overline">Equipment</p>
          <h1>${count(assets.length, "piece", "pieces")} of equipment</h1>
          <p class="equip-home-sub">
            ${count(kinds.length, "kind", "kinds")} · ${count(total, "system", "systems")}
          </p>
          ${mixBar(kinds, assets.length)}
        </header>
        <section>
          <h2 class="astra-overline">By kind</h2>
          <div class="equip-kinds">${kinds.map((k, i) => this.#kindTile(k, i))}</div>
        </section>
        ${total === 0 ? null : html`
          <section>
            <h2 class="astra-overline">Systems</h2>
            <ul class="equip-systems">
              ${air.map((g) => this.#group(g.name, g.assets, g.serves, this.cx.pageUrl(g.assets[0].id)))}
              ${systems.map((s) => this.#system(s))}
              ${plants.map((p) => this.#group(p.name, [...p.makers, ...p.pumps, ...p.terminals],
                p.loads.filter((a) => !p.terminals.includes(a)), equipUrl(this.cx, p.id)))}
            </ul>
          </section>`}
      </div>`;
  }

  /**
   * Return the tile of kind `k`, the `i`th: its icon, how many,
   * and its name; it opens a popup of its equipment by type.
   */
  #kindTile(k: KindCount, i: number): HTMLElement {
    const id = `equip-kind-${i}`;
    const button = html`
      <button type="button" class="equip-kind" popovertarget="${id}" style="--kind-color: ${color(i)}">
        <span class="equip-kind-icon">${icon(k.kind.icon)}</span>
        <span class="equip-kind-count">${k.assets.length}</span>
        <span class="equip-kind-label">${k.kind.label}</span>
      </button>`;
    const popup = html`
      <div id="${id}" class="equip-popup" popover>
        <div class="equip-popup-head">
          ${icon(k.kind.icon)}
          <span>${k.kind.label}</span>
          <span class="equip-popup-count">${k.assets.length}</span>
        </div>
        <div class="equip-popup-body">
          ${this.#byType(k.assets).map(([type, list]) => html`
            <div class="equip-popup-group">
              <p class="astra-overline">${type}</p>
              <ul>${list.map((a) => html`<li><a href="${this.cx.pageUrl(a.id)}">${a.name}</a></li>`)}</ul>
            </div>`)}
        </div>
      </div>`;
    placeUnder(popup, button, "left");
    return html`<div>${button}${popup}</div>`;
  }

  /**
   * Return system `s`, from its tree item: its top's icon, name
   * and type, a chip per kind of equipment under it, and how
   * many pieces it has, its top too.
   */
  #system(s: TreeItem): HTMLElement {
    const proj = this.cx.proj();
    const top = proj.asset(s.id)!;
    const under = descendants(s).flatMap((id) => proj.asset(id) ?? []);
    return html`
      <li class="equip-system">
        <span class="equip-system-icon">${icon(equipIcon(top.type))}</span>
        <div class="equip-system-title">
          <a href="${this.cx.pageUrl(top.id)}">${top.name}</a>
          <span>${this.#typeName(top.type)}</span>
        </div>
        <ul class="equip-system-mix">
          ${byKind(under).map((k) => html`<li title="${k.kind.label}">${icon(k.kind.icon)}${k.assets.length}</li>`)}
        </ul>
        <span class="equip-system-size">${count(under.length + 1, "piece", "pieces")}</span>
      </li>`;
  }

  /**
   * Return the plant or outside air group `name`, of `members`
   * and serving `serves`: the icon of its first member, its name,
   * a link to `href`, then a chip per kind of equipment in it,
   * and how many pieces it has.
   */
  #group(name: string, members: readonly Asset[], serves: readonly Asset[], href: string): HTMLElement {
    const first = members[0];
    return html`
      <li class="equip-system">
        <span class="equip-system-icon">${icon(equipIcon(first.type))}</span>
        <div class="equip-system-title">
          <a href="${href}">${name}</a>
          <span>Serves ${count(serves.length, "piece", "pieces")} of equipment</span>
        </div>
        <ul class="equip-system-mix">
          ${byKind(members).map((k) => html`<li title="${k.kind.label}">${icon(k.kind.icon)}${k.assets.length}</li>`)}
        </ul>
        <span class="equip-system-size">${count(members.length, "piece", "pieces")}</span>
      </li>`;
  }

  /** Return `assets` grouped by type name, both sorted by name. */
  #byType(assets: readonly Asset[]): [string, Asset[]][] {
    const groups = new Map<string, Asset[]>();
    for (const a of [...assets].sort((x, y) => collator.compare(x.name, y.name))) {
      const name = this.#typeName(a.type);
      groups.set(name, [...(groups.get(name) ?? []), a]);
    }
    return [...groups].sort(([x], [y]) => collator.compare(x, y));
  }

  /** Return the name of type `type`: "Variable Air Volume Unit". */
  #typeName(type: string): string {
    return this.cx.typeDefs().assetTypes.find((t) => t.id === type)?.name ?? (type === "" ? "Other" : type);
  }
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** A kind of equipment and the assets of it. */
interface KindCount {
  /** The kind. */
  kind: EquipKind;

  /** Its assets. */
  assets: Asset[];
}

/** Return `assets` by kind, the kind with the most first. */
function byKind(assets: readonly Asset[]): KindCount[] {
  const kinds = new Map<string, KindCount>();
  for (const a of assets) {
    const kind = equipKind(a.type);
    const k = kinds.get(kind.label) ?? { kind, assets: [] };
    k.assets.push(a);
    kinds.set(kind.label, k);
  }
  return [...kinds.values()].sort((x, y) => y.assets.length - x.assets.length);
}

/**
 * Return a bar of the mix of `kinds`: a segment each, as wide
 * as its share of `total`, in its tile's color.
 */
function mixBar(kinds: readonly KindCount[], total: number): HTMLElement {
  return html`
    <div class="equip-mix">
      ${kinds.map((k, i) => html`
        <span style="flex: ${k.assets.length / total}; background: ${color(i)}"
          title="${k.kind.label}: ${k.assets.length}"></span>`)}
    </div>`;
}

/** Return the ids of the items under `item`, at any depth. */
function descendants(item: TreeItem): string[] {
  return item.children.flatMap((c) => [c.id, ...descendants(c)]);
}

/** Return the `i`th chart color, from the first after the last. */
function color(i: number): string {
  return `var(--astra-chart-${(i % 8) + 1})`;
}

/** Return "1 piece" or "42 pieces". */
function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Compare names as people read them: "VAV-2" before "VAV-10". */
const collator = new Intl.Collator(undefined, { numeric: true });
