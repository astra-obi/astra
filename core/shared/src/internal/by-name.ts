// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "../model.ts";

/** Return -1, 0, or 1 as asset `a`'s name sorts before `b`'s. */
export function byName(a: Asset, b: Asset): number {
  return a.name.localeCompare(b.name, undefined, { numeric: true });
}
