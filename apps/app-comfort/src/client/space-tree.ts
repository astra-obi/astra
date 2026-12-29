// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { byName } from "@astra-obi/shared/by-name";
import type { Space } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { Room } from "./comfort.ts";

//////////////////////////////////////////////////////////////////////////
// spaceTree
//////////////////////////////////////////////////////////////////////////

/**
 * Return the spaces of `proj` holding `rooms` as a tree, as the
 * model nests them: buildings, then floors, then rooms, each by
 * name. Only the rooms, and the spaces they are inside, are in
 * it, so each has rooms to show; a building with none, or a
 * mechanical room, is left out.
 */
export function spaceTree(proj: Proj, rooms: readonly Room[]): SpaceNode[] {
  // the rooms, and every space they are inside
  const shown = new Set<string>();
  for (const room of rooms) {
    for (let s: Space | undefined = room.space; s !== undefined && !shown.has(s.id);) {
      shown.add(s.id);
      s = s.parentSpaceId === undefined ? undefined : proj.space(s.parentSpaceId);
    }
  }

  // each shown space's shown children
  const kids = new Map<string | undefined, Space[]>();
  for (const id of shown) {
    const s = proj.space(id)!;
    const parent = s.parentSpaceId !== undefined && shown.has(s.parentSpaceId) ? s.parentSpaceId : undefined;
    kids.set(parent, [...(kids.get(parent) ?? []), s]);
  }
  const nodes = (parent: string | undefined): SpaceNode[] =>
    (kids.get(parent) ?? [])
      .toSorted(byName)
      .map((space) => ({ space, children: nodes(space.id) }));
  return nodes(undefined);
}

/**
 * Return the space whose page is the Comfort home: the top of
 * the tree of `proj`'s spaces holding `rooms`, if it has just
 * one, such as a building; `undefined` if it has none, or more
 * than one, when the home shows every room instead.
 */
export function homeSpace(proj: Proj, rooms: readonly Room[]): Space | undefined {
  const top = spaceTree(proj, rooms);
  return top.length === 1 ? top[0].space : undefined;
}

/** A space in a space tree, and the spaces in it. */
export interface SpaceNode {
  /** The space. */
  space: Space;

  /** The spaces in it, by name; empty for none. */
  children: SpaceNode[];
}

/** Return the name of the icon of space `s`, by its type. */
export function spaceIcon(s: Space): string {
  return SPACE_ICONS[s.type] ?? "map-pin";
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** The icon of each type of space, by type. */
const SPACE_ICONS: Readonly<Record<string, string>> = {
  building: "building",
  floor: "stack-2",
  room: "door",
};
