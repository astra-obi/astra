// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { byName, compareNames } from "@astra-obi/shared/by-name";
import { type EquipItem, equipTree } from "@astra-obi/shared/equip-tree";
import type { Asset, Point } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";

//////////////////////////////////////////////////////////////////////////
// pointTree
//////////////////////////////////////////////////////////////////////////

/**
 * Return the project's points as a tree, under their equipment,
 * which is by system, as `equipTree` has it. Under each asset
 * are its points by name, each checkable. If the asset has other
 * equipment under it too, its points are in a folder of their
 * own, "Points", so they don't push that equipment down.
 *
 * An asset in two systems is in both, and so are its points, so
 * two items may be for one `point`. An item's id is its point's
 * where its asset has its own, and has the asset's item id
 * before it where not: "sys.1/a.3/s.4.2".
 */
export function pointTree(proj: Proj): PointItem[] {
  const item = (e: EquipItem): PointItem => {
    const { asset } = e;
    const points = asset === undefined ? [] : assetPoints(proj, asset).map((p): PointItem => ({
      id: e.id === asset.id ? p.id : `${e.id}/${p.id}`, label: p.name, point: p.id, checkable: true, children: [],
    }));
    return { id: e.id, label: e.label, group: asset === undefined, icon: e.icon,
      children: itemChildren(e.id, points, e.children.map(item)) };
  };
  return equipTree(proj).map(item);
}

//////////////////////////////////////////////////////////////////////////
// PointItem
//////////////////////////////////////////////////////////////////////////

/**
 * An item of `pointTree`: a group of assets, an asset, the
 * folder of an asset's points, or a point. It is what the `Tree`
 * of `@astra-obi/client/tree` takes.
 */
export interface PointItem {
  /** Id of the item, unique in its tree, as `pointTree` says. */
  id: string;

  /** Name of the group, asset, or point, or "Points". */
  label: string;

  /** Id of its point; undefined if it isn't for one. */
  point?: string;

  /** Whether it is a group of assets; undefined for a point. */
  group?: boolean;

  /** Whether it is the folder of an asset's points. */
  folder?: boolean;

  /** Number of points in a folder; undefined for the rest. */
  note?: string;

  /** Whether it has a checkbox, as a point does. */
  checkable?: boolean;

  /** Name of its icon; undefined for a point. */
  icon?: string;

  /** Items under it, in order; empty for a point. */
  children: PointItem[];
}

//////////////////////////////////////////////////////////////////////////
// itemChildren
//////////////////////////////////////////////////////////////////////////

/**
 * Return the children of item `id`, which has `points` and
 * `equip` under it. The points go in a folder if it has both.
 */
export function itemChildren(id: string, points: PointItem[], equip: PointItem[]): PointItem[] {
  if (points.length === 0 || equip.length === 0) {
    return [...points, ...equip];
  }
  return [
    { id: `${id}/points`, label: "Points", folder: true, note: String(points.length), icon: "activity",
      children: points },
    ...equip,
  ];
}

//////////////////////////////////////////////////////////////////////////
// itemPoints
//////////////////////////////////////////////////////////////////////////

/**
 * Return the id of the point of each of `items` that is for one,
 * at any depth, by the item's id.
 */
export function itemPoints(items: readonly PointItem[]): Map<string, string> {
  const points = new Map<string, string>();
  const add = (list: readonly PointItem[]) => {
    for (const { id, point, children } of list) {
      if (point !== undefined) points.set(id, point);
      add(children);
    }
  };
  add(items);
  return points;
}

//////////////////////////////////////////////////////////////////////////
// assetPoints
//////////////////////////////////////////////////////////////////////////

/** Return the points of `asset`, by name, from all sources. */
export function assetPoints(proj: Proj, asset: Asset): Point[] {
  return asset.sourceIds.flatMap((id) => proj.points(id)).sort(byName);
}

//////////////////////////////////////////////////////////////////////////
// AssetPoint
//////////////////////////////////////////////////////////////////////////

/** A point, with the asset it is a point of. */
export interface AssetPoint {
  /** The point. */
  point: Point;

  /** The asset. */
  asset: Asset;
}

/**
 * Compare `a` and `b` by the names of their assets, then by
 * their own, for a sort.
 */
export function byAsset(a: AssetPoint, b: AssetPoint): number {
  return byName(a.asset, b.asset) || compareNames(a.asset.id, b.asset.id) || byName(a.point, b.point);
}
