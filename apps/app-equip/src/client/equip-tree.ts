// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { Systems } from "@astra-obi/shared/systems";
import type { TreeItem } from "@astra-obi/client/tree";
import { isExhaust, isReturn } from "./air-stream.ts";
import { equipIcon, equipKind } from "./equip-icon.ts";
import { outsideAir, systemGroup } from "./system-group.ts";

//////////////////////////////////////////////////////////////////////////
// equipTree
//////////////////////////////////////////////////////////////////////////

/**
 * Return the project's equipment as a tree: a group "Air", then
 * a group for each plant, named for its water, then a group
 * "Exhaust", then a group for each kind of the rest that has
 * one, such as "Sensors", then what is left in a group "Other".
 * Each item links to `href(id)`: an asset by its id, a plant or
 * outside air by its `DerivedSystem.id`, "plant:a.34" or
 * "air:a.32", and any other group by its own: "air", "exhaust",
 * "sensors", or "other". Each has the icon of its type
 * (equipIcon).
 *
 * "Air" holds the outside air, then any return air that hangs
 * under nothing, as `isReturn` says, such as a return fan, then
 * each air handler with what hangs under it, as `Systems.parent`
 * says: each asset under what feeds it air, or else what first
 * feeds it anything but water, so a VAV is under its AHU, never
 * under the pump feeding its reheat. A plant holds what makes
 * its water, its pumps, then its terminals, such as unit
 * heaters. "Exhaust" holds, by name, each exhaust fan or hood
 * that hangs under nothing, as `isExhaust` says, with what hangs
 * under it, such as a hood's fan. Each kind's group, and then
 * "Other", holds, by name, each asset that hangs under nothing,
 * with what hangs under it, and any in a fed-by loop with no
 * top. An asset with others under it shows how many, as a group
 * does. A duct with no points, such as a return main, isn't in
 * it.
 */
export function equipTree(proj: Proj, href: (id: string) => string): TreeItem[] {
  const systems = Systems.of(proj);
  const assets = [...proj.assets()].filter(listed).sort(byName);
  const leaf = (a: Asset): TreeItem => ({ id: a.id, label: a.name, href: href(a.id), icon: equipIcon(a.type),
    children: [] });

  // each asset's children, and the tops
  const kids = new Map<string, Asset[]>();
  const tops: Asset[] = [];
  for (const a of assets) {
    if (systemGroup(proj, a) !== undefined) continue;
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
    const under = children.map(node);
    return { ...leaf(a), ...under.length === 0 ? {} : { note: String(under.length) }, children: under };
  };
  const nodes = tops.map((a) => [a, node(a)] as const);
  for (const a of assets) {
    if (!placed.has(a.id) && systemGroup(proj, a) === undefined) nodes.push([a, node(a)]);
  }

  // a group of members, a link to its page
  const group = (id: string, label: string, icon: string, children: TreeItem[]): TreeItem[] =>
    children.length === 0 ? [] : [{ id, label, group: true, href: href(id), icon, children }];

  // air: its outside air, its return air, then its air handlers
  const outside = outsideAir(proj).flatMap((g) => group(g.id, g.name, equipIcon(g.assets[0].type),
    g.assets.filter(listed).map(leaf)));
  const heads = (a: Asset) => systems.systemOf(a)?.head?.id === a.id;
  const handlers = nodes.filter(([a]) => heads(a)).map(([, item]) => item);
  const others = nodes.filter(([a]) => !heads(a));
  const returns = others.filter(([a]) => isReturn(a)).map(([, item]) => item);
  const air = group("air", "Air", equipIcon("mech.ahu"), [...outside, ...returns, ...handlers]);

  // each plant: what makes its water, its pumps, its terminals
  const plants = systems.plants().flatMap((p) => group(p.id, p.name, equipIcon(p.assets[0].type), p.assets.map(leaf)));

  // exhaust, then the rest by kind, then what is left
  const rest = others.filter(([a]) => !isReturn(a));
  const exhaust = group("exhaust", "Exhaust", equipIcon("mech.fan"),
    rest.filter(([a]) => isExhaust(a)).map(([, item]) => item));
  const left = rest.filter(([a]) => !isExhaust(a));
  const kinds = KIND_GROUPS.flatMap((label) => {
    const of = left.filter(([a]) => equipKind(a.type).label === label);
    return of.length === 0 ? [] : group(label.toLowerCase(), label, equipKind(of[0][0].type).icon,
      of.map(([, i]) => i));
  });
  const other = group("other", "Other", equipIcon(""),
    left.filter(([a]) => !KIND_GROUPS.includes(equipKind(a.type).label)).map(([, item]) => item));

  return [...air, ...plants, ...exhaust, ...kinds, ...other];
}

//////////////////////////////////////////////////////////////////////////
// treePath
//////////////////////////////////////////////////////////////////////////

/**
 * Return the items of `items`, at any depth, from the top down
 * to the item with id `id`, it last; or none if there is none.
 */
export function treePath(items: readonly TreeItem[], id: string): TreeItem[] {
  for (const item of items) {
    if (item.id === id) return [item];
    const below = treePath(item.children, id);
    if (below.length > 0) return [item, ...below];
  }
  return [];
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return true if asset `a` is in the tree: anything but a duct
 * with no points, such as a return main, which is in the model
 * only to say where air goes, and is nothing to service.
 */
function listed(a: Asset): boolean {
  return a.type !== "mech.duct" || a.sourceIds.length > 0;
}

/** Compare names as people read them: "VAV-2" before "VAV-10". */
const collator = new Intl.Collator(undefined, { numeric: true });

function byName(a: Asset, b: Asset): number {
  return collator.compare(a.name, b.name);
}

/**
 * Kinds, as equipKind names them, that have their own group in
 * place of "Other", in order.
 */
const KIND_GROUPS: readonly string[] = [
  "Sensors", "Meters", "Controls", "Electrical", "Lighting", "Fire", "Security",
];

/** Add `value` to the list at `key`, starting one if none. */
function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list === undefined) {
    map.set(key, [value]);
  } else {
    list.push(value);
  }
}
