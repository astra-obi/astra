// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point } from "@astra-obi/shared/model";

//////////////////////////////////////////////////////////////////////////
// chartGroups
//////////////////////////////////////////////////////////////////////////

/**
 * Return `points` in groups to chart together, so each chart
 * has one value axis: a group for each unit of number points,
 * one of on/off points, and one of state points; in the order
 * of their first point given. A group of more than `max` points
 * is split into groups of `max`, in order.
 */
export function chartGroups(points: readonly Point[], max: number): Point[][] {
  const groups = Map.groupBy(points, (p) => p.kind === "num" ? `num:${p.unit ?? ""}` : p.kind);
  return [...groups.values()].flatMap((list) => {
    const parts: Point[][] = [];
    for (let i = 0; i < list.length; i += max) {
      parts.push(list.slice(i, i + max));
    }
    return parts;
  });
}
