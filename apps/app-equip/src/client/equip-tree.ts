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
 * Return the project's equipment as a tree: a group for each type
 * of air handler, then each plant, then the rest in a group
 * "Other". Each asset links to `href(id)`, and it and each group
 * have the icon of its type (equipIcon).
 *
 * Under each air handler is its system, as `Systems.parent`
 * says: each asset under what feeds it air, or else what first
 * feeds it anything but water, so a VAV is under its AHU, never
 * under the pump feeding its reheat. An outside air group goes
 * in the group of the air handlers it serves, after them. A
 * plant holds what makes its water, then its pumps. Under
 * "Other", by name, is each asset that hangs under nothing, with
 * what hangs under it, and any in a fed-by loop with no top.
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

  // each top's system; each asset in one place only, so a loop
  // in a bad model ends, and what is left of a loop is a top too
  const placed = new Set<string>();
  const node = (a: Asset): TreeItem => {
    placed.add(a.id);
    const children = (kids.get(a.id) ?? []).filter((d) => !placed.has(d.id));
    return { ...leaf(a), children: children.map(node) };
  };
  const nodes = tops.map((a) => [a, node(a)] as const);
  for (const a of assets) {
    if (!placed.has(a.id) && systems.groupOf(a) === undefined) nodes.push([a, node(a)]);
  }

  // a group of members
  const group = (id: string, label: string, members: Asset[]): TreeItem =>
    ({ id, label, group: true, icon: equipIcon(members[0].type), children: members.map(leaf) });

  // the air handlers by type, each type's outside air after them
  const handlers = new Map<string, TreeItem[]>();
  const other: TreeItem[] = [];
  for (const [a, item] of nodes) {
    if (systems.isHandler(a)) push(handlers, a.type, item); else other.push(item);
  }
  for (const g of systems.outsideAir()) {
    push(handlers, g.serves[0].type, group(g.id, g.name, g.assets));
  }
  const names = new Map(typeDefs.assetTypes.map((t) => [t.id, t.name]));
  const byType = [...handlers].map(([type, list]): TreeItem => ({
    id: `type:${type}`,
    label: names.get(type) ?? type,
    group: true,
    icon: equipIcon(type),
    children: list,
  }));

  // the plants, each what makes its water, then its pumps
  const plants = systems.plants().map((p) => group(p.id, p.name, [...p.makers, ...p.pumps]));

  // the rest
  const rest: TreeItem[] = other.length === 0 ? [] : [{
    id: "other",
    label: "Other",
    group: true,
    icon: equipIcon("generic"),
    children: other.sort(byLabel),
  }];

  return [...byType.sort(byLabel), ...plants, ...rest];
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
