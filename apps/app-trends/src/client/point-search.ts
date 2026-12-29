// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { itemChildren, type PointItem } from "./point-tree.ts";

//////////////////////////////////////////////////////////////////////////
// searchPoints
//////////////////////////////////////////////////////////////////////////

/**
 * Return what matches `query` in `items`, a `pointTree`, as a
 * smaller tree with the same ids. Every word of the query must
 * be in the name of a point or of its asset, in any case, so
 * "vav-2 temp" finds the "Zone Temp" of "VAV-2".
 *
 * An asset whose own name has every word is a match too. It
 * keeps all its points, but starts collapsed. A group whose name
 * has every word keeps everything, if nothing in it matches.
 *
 * Only the first `max` matches are in the tree, so a search for
 * a common word stays quick. With no words, nothing matches.
 */
export function searchPoints(items: readonly PointItem[], query: string, max: number): PointSearch {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w !== "");
  const matches = (name: string) => words.every((w) => name.includes(w));
  const expanded: string[] = [];
  let found = 0;

  const search = (item: PointItem): PointItem[] => {
    const name = item.label.toLowerCase();
    const named = matches(name);
    let points = item.children.flatMap((c) => c.folder ? c.children : c.point !== undefined ? [c] : []);
    if (named && !item.group) {
      if (++found > max) points = [];
    } else {
      points = points.filter((p) => matches(`${name}\n${p.label.toLowerCase()}`) && ++found <= max);
    }
    const shown = named && !item.group && found <= max;

    // its equipment, searched after its own points, so matches
    // count from the top down
    const equip = item.children.filter((c) => !c.folder && c.point === undefined).flatMap(search);
    if (points.length === 0 && equip.length === 0 && !shown) {
      return named && item.group && ++found <= max ? [item] : [];
    }

    // open what leads to a match, but not the points of an asset
    // that matched by its own name
    const children = itemChildren(item.id, points, equip);
    if (equip.length > 0 || !named) expanded.push(item.id);
    if (!named) expanded.push(...children.filter((c) => c.folder).map((c) => c.id));
    return [{ ...item, children }];
  };

  const kept = words.length === 0 ? [] : items.flatMap(search);
  return { items: kept, expanded, more: found > max };
}

//////////////////////////////////////////////////////////////////////////
// PointSearch
//////////////////////////////////////////////////////////////////////////

/** What `searchPoints` found. */
export interface PointSearch {
  /** The items that match, under the items they were under. */
  items: PointItem[];

  /** Ids of the items to expand, so the matches show. */
  expanded: string[];

  /** Whether there were more matches than are in `items`. */
  more: boolean;
}
