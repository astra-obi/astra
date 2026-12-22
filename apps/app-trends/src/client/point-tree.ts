// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { TypeDefs } from "@astra-obi/shared/type-defs";

//////////////////////////////////////////////////////////////////////////
// PointNode
//////////////////////////////////////////////////////////////////////////

/** A node of the point tree: an asset, a type, or a point. */
export interface PointNode {
  /** Id of the asset or point; "type:{type}" for a type. */
  id: string;

  /** Name of the asset, the type, or the point. */
  label: string;

  /** What the node is. */
  kind: "asset" | "type" | "point";

  /**
   * Type of the asset, or of a type's assets; "" for a point.
   */
  type: string;

  /** Nodes under it, in order; empty for a point. */
  children: PointNode[];
}

//////////////////////////////////////////////////////////////////////////
// pointTree
//////////////////////////////////////////////////////////////////////////

/**
 * Return the project's points as a tree, under their equipment,
 * which is by system as the Equipment app has it: each system
 * from its top down the fed-by graph, then the rest by type.
 * Under each asset are its points, from all its sources; then
 * the assets it feeds.
 *
 * An asset fed by more than one shows once, under its first
 * feed: a VAV under its AHU, not also under the boiler feeding
 * its reheat. A top is an asset with no first feed in the
 * project; a top that feeds nothing, or an asset in a fed-by
 * loop with no top, shows under its type's group instead.
 */
export function pointTree(proj: Proj, typeDefs: TypeDefs): PointNode[] {
  const assets = [...proj.assets()].sort(byName);

  // each asset's first-fed assets, and the tops
  const feeds = new Map<string, Asset[]>();
  const tops: Asset[] = [];
  for (const a of assets) {
    const feed = a.fedByAssetIds[0];
    if (feed !== undefined && proj.asset(feed) !== undefined) {
      push(feeds, feed, a);
    } else {
      tops.push(a);
    }
  }

  // an asset, its points, then what it feeds
  const item = (a: Asset, children: PointNode[]): PointNode => ({
    id: a.id,
    label: a.name,
    kind: "asset",
    type: a.type,
    children: [...assetPoints(proj, a).map(pointNode), ...children],
  });

  // the systems, from their tops; each asset in one place only,
  // so a loop in a bad model ends
  const placed = new Set<string>();
  const node = (a: Asset): PointNode => {
    placed.add(a.id);
    const children = (feeds.get(a.id) ?? []).filter((d) => !placed.has(d.id));
    return item(a, children.map(node));
  };
  const systems = tops.filter((a) => feeds.has(a.id)).map(node);

  // the rest, by type
  const byType = new Map<string, Asset[]>();
  for (const a of assets) {
    if (!placed.has(a.id)) {
      push(byType, a.type, a);
    }
  }
  const names = new Map(typeDefs.assetTypes.map((t) => [t.id, t.name]));
  const groups = [...byType].map(([type, list]): PointNode => ({
    id: `type:${type}`,
    label: names.get(type) ?? (type === "" ? "Other" : type),
    kind: "type",
    type,
    children: list.map((a) => item(a, [])),
  }));

  return [...systems, ...groups.sort(byLabel)];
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

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Return the node of point `p`. */
function pointNode(p: Point): PointNode {
  return { id: p.id, label: p.name, kind: "point", type: "", children: [] };
}

/** Compare names as people read them: "VAV-2" before "VAV-10". */
const collator = new Intl.Collator(undefined, { numeric: true });

function byName(a: Asset, b: Asset): number {
  return collator.compare(a.name, b.name);
}

function byLabel(a: PointNode, b: PointNode): number {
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
