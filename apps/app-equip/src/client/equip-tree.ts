// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import type { TreeItem } from "@astra-obi/client/tree";
import { equipIcon } from "./equip-icon.ts";

//////////////////////////////////////////////////////////////////////////
// equipTree
//////////////////////////////////////////////////////////////////////////

/**
 * Return the project's equipment as a tree, by system: each
 * system from its top down the fed-by graph, then the rest by
 * type. Each asset links to `href(id)`, and it and each type
 * have the icon of the type (equipIcon).
 *
 * An asset fed by more than one shows once, under its first
 * feed: a VAV under its AHU, not also under the boiler feeding
 * its reheat. A top is an asset with no first feed in the
 * project; a top that feeds nothing, or an asset in a fed-by
 * loop with no top, shows under its type's group instead.
 */
export function equipTree(proj: Proj, typeDefs: TypeDefs, href: (id: string) => string): TreeItem[] {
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

  // the systems, from their tops; each asset in one place only,
  // so a loop in a bad model ends
  const placed = new Set<string>();
  const node = (a: Asset): TreeItem => {
    placed.add(a.id);
    const children = (feeds.get(a.id) ?? []).filter((d) => !placed.has(d.id));
    return { id: a.id, label: a.name, href: href(a.id), icon: equipIcon(a.type), children: children.map(node) };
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
  const groups = [...byType].map(([type, list]): TreeItem => ({
    id: `type:${type}`,
    label: names.get(type) ?? (type === "" ? "Other" : type),
    group: true,
    icon: equipIcon(type),
    children: list.map((a) => ({ id: a.id, label: a.name, href: href(a.id), icon: equipIcon(a.type), children: [] })),
  }));

  return [...systems, ...groups.sort(byLabel)];
}

//////////////////////////////////////////////////////////////////////////
// systemPath
//////////////////////////////////////////////////////////////////////////

/**
 * Return the assets above `asset` in its system, top first: its
 * first feed, that one's first feed, and so on, as the tree
 * shows them; empty if it has no feed in the project.
 */
export function systemPath(proj: Proj, asset: Asset): Asset[] {
  const path: Asset[] = [];
  const seen = new Set([asset.id]);
  for (let up = firstFeed(proj, asset); up !== undefined && !seen.has(up.id); up = firstFeed(proj, up)) {
    seen.add(up.id);
    path.unshift(up);
  }
  return path;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Return the asset that first feeds `asset`, if it is in `proj`. */
function firstFeed(proj: Proj, asset: Asset): Asset | undefined {
  const id = asset.fedByAssetIds[0];
  return id === undefined ? undefined : proj.asset(id);
}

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
