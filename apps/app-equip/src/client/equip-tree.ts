// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { Systems } from "@astra-obi/shared/systems";
import type { TreeItem } from "@astra-obi/client/tree";
import { equipIcon, equipKind } from "./equip-icon.ts";

//////////////////////////////////////////////////////////////////////////
// equipTree
//////////////////////////////////////////////////////////////////////////

/**
 * Return the project's equipment as a tree: a group "Air", then
 * a group for each plant, named for its water, then a group
 * "Exhaust", then a group for each kind of the rest that has
 * one, such as "Sensors", then what is left in a group "Other".
 * Each asset links to `href(id)`, and each plant to `href` of
 * its id, as `Plant.id`, "plant:a.34". Each asset and group has
 * the icon of its type (equipIcon).
 *
 * "Air" holds each outside air group, then each air handler with
 * its system, as `Systems.parent` says: each asset under what
 * feeds it air, or else what first feeds it anything but water,
 * so a VAV is under its AHU, never under the pump feeding its
 * reheat. A plant holds what makes its water, its pumps, then
 * its terminals, such as unit heaters. "Exhaust" holds, by name,
 * each exhaust fan or hood that hangs under nothing, as
 * `Systems.isExhaust` says, with what hangs under it, such as a
 * hood's fan. Each kind's group, and then "Other", holds, by
 * name, each asset that hangs under nothing, with what hangs
 * under it, and any in a fed-by loop with no top. An asset with
 * others under it notes how many: "8 VAVs".
 */
export function equipTree(proj: Proj, href: (id: string) => string): TreeItem[] {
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
    const under = children.map(node);
    const note = under.length === 0 ? undefined : sayUnder(proj, under);
    return { ...leaf(a), ...note === undefined ? {} : { note }, children: under };
  };
  const nodes = tops.map((a) => [a, node(a)] as const);
  for (const a of assets) {
    if (!placed.has(a.id) && systems.groupOf(a) === undefined) nodes.push([a, node(a)]);
  }

  // a group of members
  const group = (id: string, label: string, icon: string, children: TreeItem[]): TreeItem[] =>
    children.length === 0 ? [] : [{ id, label, group: true, icon, children }];

  // air: its outside air, then its air handlers
  const outside = systems.outsideAir().flatMap((g) => group(g.id, g.name, equipIcon(g.assets[0].type),
    g.assets.map(leaf)));
  const handlers = nodes.filter(([a]) => systems.isHandler(a)).map(([, item]) => item);
  const air = group("air", "Air", equipIcon("mech.ahu"), [...outside, ...handlers]);

  // each plant, a link to its page: what makes its water, its
  // pumps, its terminals
  const plants = systems.plants().flatMap((p) => {
    const members = [...p.makers, ...p.pumps, ...p.terminals];
    return group(p.id, p.name, equipIcon(members[0].type), members.map(leaf))
      .map((item) => ({ ...item, href: href(p.id) }));
  });

  // exhaust, then the rest by kind, then what is left
  const rest = nodes.filter(([a]) => !systems.isHandler(a));
  const exhaust = group("exhaust", "Exhaust", equipIcon("mech.fan"),
    rest.filter(([a]) => systems.isExhaust(a)).map(([, item]) => item));
  const left = rest.filter(([a]) => !systems.isExhaust(a));
  const kinds = KIND_GROUPS.flatMap((label) => {
    const of = left.filter(([a]) => equipKind(a.type).label === label);
    return of.length === 0 ? [] : group(`kind:${label}`, label, equipKind(of[0][0].type).icon, of.map(([, i]) => i));
  });
  const other = group("other", "Other", equipIcon(""),
    left.filter(([a]) => !KIND_GROUPS.includes(equipKind(a.type).label)).map(([, item]) => item));

  return [...air, ...plants, ...exhaust, ...kinds, ...other];
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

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

/** Short names of the types often under others, one and many. */
const SHORT: Readonly<Record<string, readonly [string, string]>> = {
  "mech.vav": ["VAV", "VAVs"],
  "mech.cav": ["CAV", "CAVs"],
  "mech.fcu": ["FCU", "FCUs"],
  "mech.chilled_beam": ["chilled beam", "chilled beams"],
  "mech.vrf_indoor": ["indoor unit", "indoor units"],
  "mech.split_indoor": ["indoor unit", "indoor units"],
};

/**
 * Return how many assets are in `items` and under them: "8 VAVs"
 * if all are one type with a short name, else "9 pieces".
 */
function sayUnder(proj: Proj, items: readonly TreeItem[]): string {
  const ids = items.flatMap(function all(i: TreeItem): string[] {
    return [i.id, ...i.children.flatMap(all)];
  });
  const types = new Set(ids.map((id) => proj.asset(id)?.type ?? ""));
  const short = types.size === 1 ? SHORT[[...types][0]] : undefined;
  const [one, many] = short ?? ["piece", "pieces"];
  return `${ids.length} ${ids.length === 1 ? one : many}`;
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
