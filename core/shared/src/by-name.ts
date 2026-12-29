// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// byName
//////////////////////////////////////////////////////////////////////////

/**
 * Compare `a` and `b` by name as people read them, for a sort:
 * "VAV-2" before "VAV-10". It takes anything with a name.
 *
 *     const assets = [...proj.assets()].sort(byName);
 */
export function byName(a: { name: string }, b: { name: string }): number {
  return compareNames(a.name, b.name);
}

//////////////////////////////////////////////////////////////////////////
// compareNames
//////////////////////////////////////////////////////////////////////////

/** Compare names `a` and `b` as people read them, for a sort. */
export function compareNames(a: string, b: string): number {
  return collator.compare(a, b);
}

const collator = new Intl.Collator(undefined, { numeric: true });
