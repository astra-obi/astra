// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Access: the access levels a user can have on an app (see spec/access.md)
//

/** An access level. Each includes the ones before it. */
export type AccessLevel = "read" | "edit" | "control";

/** The levels, lowest first. */
export const accessLevels: readonly AccessLevel[] = ["read", "edit", "control"];

/** Return whether `v` is an access level. */
export function isAccessLevel(v: unknown): v is AccessLevel {
  return accessLevels.includes(v as AccessLevel);
}
