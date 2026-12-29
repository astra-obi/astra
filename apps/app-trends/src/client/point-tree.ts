// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { type EquipItem, equipTree } from "@astra-obi/shared/equip-tree";
import type { Asset, Point } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";

//////////////////////////////////////////////////////////////////////////
// pointTree
//////////////////////////////////////////////////////////////////////////

/**
 * Return the project's points as a tree, under their equipment,
 * which is by system, as `equipTree` has it. Under each asset
 * are its points, as `assetPoints` lists them, each checkable,
 * then the assets under it.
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
      children: [...points, ...e.children.map(item)] };
  };
  return equipTree(proj).map(item);
}

//////////////////////////////////////////////////////////////////////////
// PointItem
//////////////////////////////////////////////////////////////////////////

/**
 * An item of `pointTree`: a group of assets, an asset, or a
 * point. It is what the `Tree` of `@astra-obi/client/tree`
 * takes.
 */
export interface PointItem {
  /** Id of the item, unique in its tree, as `pointTree` says. */
  id: string;

  /** Name of the group, asset, or point. */
  label: string;

  /** Id of its point; undefined if it isn't for one. */
  point?: string;

  /** Whether it is a group; undefined for a point. */
  group?: boolean;

  /** Whether it has a checkbox, as a point does. */
  checkable?: boolean;

  /** Name of its icon; undefined for a point. */
  icon?: string;

  /** Items under it, in order; empty for a point. */
  children: PointItem[];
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

/**
 * Return the points of `asset`, from all its sources, in the
 * order its sources and their maps list them.
 */
export function assetPoints(proj: Proj, asset: Asset): Point[] {
  return asset.sourceIds.flatMap((id) => proj.points(id));
}
