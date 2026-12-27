// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { Systems } from "@astra-obi/shared/systems";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import type { TreeItem } from "@astra-obi/client/tree";
import { equipIcon } from "./equip-icon.ts";

//////////////////////////////////////////////////////////////////////////
// equipTree
//////////////////////////////////////////////////////////////////////////

/**
 * Return the project's equipment as a tree, by system: each
 * system from its top down, then each outside air group, then
 * each plant, then the rest by type. Each asset links to
 * `href(id)`, and it and each type have the icon of the type
 * (equipIcon).
 *
 * An asset hangs under what feeds it air, or else what first
 * feeds it anything but water, as `Systems.parent` says: a VAV
 * under its AHU, never under the pump feeding its reheat. An
 * outside air group holds the fans and heat wheels that bring
 * air to air handlers, so an AHU is a top; a plant groups what
 * makes its water and its pumps. A top is an asset that hangs
 * under nothing; a top that feeds nothing, or an asset in a
 * fed-by loop with no top, shows under its type's group
 * instead.
 */
export function equipTree(proj: Proj, typeDefs: TypeDefs, href: (id: string) => string): TreeItem[] {
  const systems = Systems.of(proj);
  const assets = [...proj.assets()].sort(byName);
  const leaf = (a: Asset): TreeItem => ({ id: a.id, label: a.name, href: href(a.id), icon: equipIcon(a.type),
    children: [] });

  // each asset's children, and the tops
  const kids = new Map<string, Asset[]>();
  const tops: Asset[] = [];
  for (const a of assets) {
    if (systems.groupOf(a) !== undefined) continue;
    const parent = systems.parent(a);
    if (parent !== undefined) {
      push(kids, parent.id, a);
    } else {
      tops.push(a);
    }
  }

  // the systems, from their tops; each asset in one place only,
  // so a loop in a bad model ends
  const placed = new Set<string>();
  const node = (a: Asset): TreeItem => {
    placed.add(a.id);
    const children = (kids.get(a.id) ?? []).filter((d) => !placed.has(d.id));
    return { ...leaf(a), children: children.map(node) };
  };
  const tree = tops.filter((a) => kids.has(a.id)).map(node);

  // the outside air groups, each in the order air goes; then the
  // plants, each what makes its water, then its pumps
  const group = (id: string, label: string, members: Asset[]): TreeItem => {
    for (const a of members) placed.add(a.id);
    return { id, label, group: true, icon: equipIcon(members[0].type), children: members.map(leaf) };
  };
  const air = systems.outsideAir().map((g) => group(g.id, g.name, g.assets));
  const plants = systems.plants().map((p) => group(p.id, p.name, [...p.makers, ...p.pumps]));

  // the rest, by type
  const byType = new Map<string, Asset[]>();
  for (const a of assets) {
    if (!placed.has(a.id)) {
      push(byType, a.type, a);
    }
  }
  const names = new Map(typeDefs.assetTypes.map((t) => [t.id, t.name]));
  const groups = [...byType].map(([type, list]): TreeItem => ({
    id: `type:${type}`,
    label: names.get(type) ?? (type === "" ? "Other" : type),
    group: true,
    icon: equipIcon(type),
    children: list.map(leaf),
  }));

  return [...tree, ...air, ...plants, ...groups.sort(byLabel)];
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Compare names as people read them: "VAV-2" before "VAV-10". */
const collator = new Intl.Collator(undefined, { numeric: true });

function byName(a: Asset, b: Asset): number {
  return collator.compare(a.name, b.name);
}

function byLabel(a: TreeItem, b: TreeItem): number {
  return collator.compare(a.label, b.label);
}

/** Add `value` to the list at `key`, starting one if none. */
function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list === undefined) {
    map.set(key, [value]);
  } else {
    list.push(value);
  }
}
