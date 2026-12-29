// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { byName } from "./by-name.ts";
import { equipIcon, equipKind } from "./equip-kind.ts";
import type { Asset, System } from "./model.ts";
import type { Proj } from "./proj.ts";
import { isAway, isOutsideAir, systemParts } from "./systems.ts";

//////////////////////////////////////////////////////////////////////////
// equipTree
//////////////////////////////////////////////////////////////////////////

/**
 * Return the project's equipment as a tree: a group "Air" of its
 * systems of air, then a group for each other system, such as
 * "Hot Water", in the order of `projSystems`, then a group for
 * each kind of what is in no system, such as "Sensors".
 *
 *     const items = equipTree(proj, (id) => cx.pageUrl(id));
 *     const tree = new Tree(items, { label: "Equipment" });
 *
 * A system with a head, such as an AHU's, is its head, with the
 * rest of the system under it. Any other is a group, by the
 * system's name. In both, each asset hangs under the first in
 * the system that feeds it, so a VAV is under its AHU; but the
 * assets of a system of water, or of outside air, are one list,
 * in the order of `systemPieces`.
 *
 * What is in no system hangs under the first of its own kind,
 * also in none, that feeds it, as a submeter does. Those of the
 * kind "Air" are in the group "Air", after its systems.
 *
 * An item's id is its asset's or system's, or for a kind, its
 * name in lower case: "sensors". An asset in several systems is
 * in each, but only has its own id in the one it heads, or makes
 * or pumps the water of, or else the first; in the others, it is
 * "sys.1/a.3". Each item links to `href` of the asset, system,
 * or kind's id, if given, and has the icon of its type. An
 * asset with others under it shows how many, as a group does.
 * What `isListed` says isn't listed isn't in it.
 */
export function equipTree(proj: Proj, href?: (id: string) => string): EquipItem[] {
  const systems = projSystems(proj);
  const mainOf = mainSystems(proj, systems);

  const group = (id: string, label: string, icon: string, children: EquipItem[]): EquipItem[] =>
    children.length === 0 ? [] : [{ id, label, group: true, href: href?.(id), icon, children }];

  // each system: its head, or a group
  const systemItems = (system: System): EquipItem[] => {
    const pieces = systemPieces(proj, system);
    const { head } = systemParts(proj, system);
    const item = (a: Asset, children: EquipItem[]) => assetItem(a, children, href,
      mainOf.get(a.id) === system ? a.id : `${system.id}/${a.id}`);
    if (system.type === "water" || isOutsideAir(system)) {
      return group(system.id, system.name, systemIcon(proj, system), pieces.map((a) => item(a, [])));
    }
    const parent = (a: Asset) => a === head ? undefined
      : pieces.find((b) => b !== a && !isAway(b) && a.fedByAssetIds.includes(b.id)) ?? head;
    const items = nest(pieces, parent, item);
    return head === undefined ? group(system.id, system.name, systemIcon(proj, system), items) : items;
  };

  // what is in no system, by kind
  const loose = proj.assets().filter((a) => isListed(a) && !mainOf.has(a.id)).toArray().sort(byName);
  const kindItems = (label: string): EquipItem[] => {
    const of = loose.filter((a) => equipKind(a.type).label === label);
    return nest(of, (a) => of.find((b) => b !== a && a.fedByAssetIds.includes(b.id)),
      (a, children) => assetItem(a, children, href, a.id));
  };

  const air = systems.filter((s) => s.type === "air");
  return [
    ...group("air", "Air", equipIcon("mech.ahu"), [...air.flatMap(systemItems), ...kindItems("Air")]),
    ...systems.filter((s) => s.type !== "air").flatMap(systemItems),
    ...KINDS.flatMap((label) => {
      const items = kindItems(label);
      const first = loose.find((a) => equipKind(a.type).label === label);
      return group(label.toLowerCase(), label, equipIcon(first?.type ?? ""), items);
    }),
  ];
}

//////////////////////////////////////////////////////////////////////////
// EquipItem
//////////////////////////////////////////////////////////////////////////

/**
 * An item of `equipTree`: an asset, or a group of them. It is
 * what the `Tree` of `@astra-obi/client/tree` takes.
 */
export interface EquipItem {
  /** Id of the item, unique in its tree, as `equipTree` says. */
  id: string;

  /** Name shown: its asset's, its system's, or its kind's. */
  label: string;

  /** Asset it is for; undefined if it is a group. */
  asset?: Asset;

  /** Whether it is a group; undefined if it is an asset. */
  group?: boolean;

  /** Number of items under an asset; undefined if none are. */
  note?: string;

  /** URL of its page; undefined if it links to none. */
  href?: string;

  /** Name of its icon. */
  icon: string;

  /** Items under it, in order; empty for none. */
  children: EquipItem[];
}

//////////////////////////////////////////////////////////////////////////
// treePath
//////////////////////////////////////////////////////////////////////////

/**
 * Return the items of `items`, at any depth, from the top down
 * to the item with id `id`, it last; or none if there is none.
 */
export function treePath(items: readonly EquipItem[], id: string): EquipItem[] {
  for (const item of items) {
    if (item.id === id) return [item];
    const below = treePath(item.children, id);
    if (below.length > 0) return [item, ...below];
  }
  return [];
}

//////////////////////////////////////////////////////////////////////////
// projSystems
//////////////////////////////////////////////////////////////////////////

/**
 * Return the systems of `proj` in the order to list them:
 * outside air, then the other systems of air, then exhaust air,
 * then every other, each by name. One with nothing to list, as
 * `systemPieces` says, is left out.
 */
export function projSystems(proj: Proj): System[] {
  const rank = (s: System) => s.type !== "air" ? 3 : isOutsideAir(s) ? 0 : s.props.air_stream === "exhaust" ? 2 : 1;
  return proj.systems().filter((s) => systemPieces(proj, s).length > 0).toArray()
    .sort((a, b) => rank(a) - rank(b) || byName(a, b));
}

//////////////////////////////////////////////////////////////////////////
// systemPieces
//////////////////////////////////////////////////////////////////////////

/**
 * Return the equipment in `system`, in the order `systemParts`
 * gives, but for what `isListed` says isn't listed.
 */
export function systemPieces(proj: Proj, system: System): Asset[] {
  return systemParts(proj, system).assets.filter(isListed);
}

//////////////////////////////////////////////////////////////////////////
// systemIcon
//////////////////////////////////////////////////////////////////////////

/** Return the icon of `system`: that of its first piece. */
export function systemIcon(proj: Proj, system: System): string {
  return equipIcon(systemPieces(proj, system)[0]?.type ?? "");
}

//////////////////////////////////////////////////////////////////////////
// isListed
//////////////////////////////////////////////////////////////////////////

/**
 * Return true if `asset` is listed: anything but a duct with no
 * points, such as a return main, which is in the model only to
 * say where air goes, and is nothing to service.
 */
export function isListed(asset: Asset): boolean {
  return asset.type !== "mech.duct" || asset.sourceIds.length > 0;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return the main system of each asset in any of `systems`, by
 * the asset's id: the one it heads, or makes or pumps the water
 * of, or else the first it is in.
 */
function mainSystems(proj: Proj, systems: readonly System[]): Map<string, System> {
  const mains = new Map<string, System>();
  const add = (s: System, assets: readonly Asset[]) => {
    for (const a of assets) if (!mains.has(a.id)) mains.set(a.id, s);
  };
  for (const s of systems) {
    const { head, makers, pumps } = systemParts(proj, s);
    add(s, [...head === undefined ? [] : [head], ...makers, ...pumps]);
  }
  for (const s of systems) add(s, systemPieces(proj, s));
  return mains;
}

/** Return the item, `id`, of asset `a` with `children`. */
function assetItem(a: Asset, children: EquipItem[], href: ((id: string) => string) | undefined, id: string): EquipItem {
  return { id, label: a.name, asset: a, href: href?.(a.id), icon: equipIcon(a.type),
    ...children.length === 0 ? {} : { note: String(children.length) }, children };
}

/**
 * Return an item for each of `assets`, in order, from `item`,
 * each under its `parent`, or at the top if it has none. Each is
 * in one place only, so in a loop of what feeds what, the first
 * is at the top.
 */
function nest(assets: readonly Asset[], parent: (a: Asset) => Asset | undefined,
  item: (a: Asset, children: EquipItem[]) => EquipItem): EquipItem[] {
  const placed = new Set<Asset>();
  const place = (a: Asset): EquipItem => {
    placed.add(a);
    const under = assets.filter((b) => parent(b) === a && !placed.has(b));
    return item(a, under.map(place));
  };
  const tops = assets.filter((a) => parent(a) === undefined).map(place);
  return [...tops, ...assets.flatMap((a) => placed.has(a) ? [] : [place(a)])];
}

/**
 * The kinds, as `equipKind` names them, of the groups of what is
 * in no system, in order. "Air" isn't here, as it is in the
 * group "Air" with the systems of air.
 */
const KINDS: readonly string[] = [
  "Fans", "Heating", "Cooling", "Water", "Sensors", "Meters", "Controls", "Electrical", "Lighting", "Fire",
  "Security", "Other",
];
