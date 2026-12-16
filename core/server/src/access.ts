// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Access: the access levels a user can have on an app, what a route needs,
// and whether a user has it (see spec/access.md)
//

import type { User } from "./user.ts";

/** An access level. Each includes the ones before it. */
export type AccessLevel = "read" | "edit" | "control";

/** @nodoc The levels, lowest first. */
export const accessLevels: readonly AccessLevel[] = ["read", "edit", "control"];

/** @nodoc Return whether `v` is an access level. */
export function isAccessLevel(v: unknown): v is AccessLevel {
  return accessLevels.includes(v as AccessLevel);
}

/**
 * @nodoc
 * A user's grant on one app, over their default level: a level, raising or
 * lowering it, or deny, refusing them the app.
 */
export type AppGrant = AccessLevel | "deny";

/** @nodoc Return whether `v` is an app grant. */
export function isAppGrant(v: unknown): v is AppGrant {
  return v === "deny" || isAccessLevel(v);
}

/**
 * What a route needs: anyone (public), anyone signed in (user), a level on its
 * app, or an admin.
 */
export type RouteAccess = "public" | "user" | AccessLevel | "admin";

/** @nodoc The route accesses, from anyone to admins only. */
export const routeAccesses: readonly RouteAccess[] = ["public", "user", ...accessLevels, "admin"];

/** @nodoc Return whether `v` is a route access. */
export function isRouteAccess(v: unknown): v is RouteAccess {
  return routeAccesses.includes(v as RouteAccess);
}

/**
 * @nodoc
 * Return whether `user` has at least `level` on `app`: their grant for the
 * app if they have one, else their default level (as for core data, `app`
 * undefined). A grant of deny has no level. An admin has every level on
 * every app.
 */
export function can(user: User, app: string | undefined, level: AccessLevel): boolean {
  if (user.admin) {
    return true;
  }
  const has = (app === undefined ? undefined : user.grants[app]) ?? user.defaultLevel;
  return has !== "deny" && accessLevels.indexOf(has) >= accessLevels.indexOf(level);
}

/**
 * @nodoc
 * Return whether `user` (undefined: not signed in) may call a
 * route that needs `access` on `app`.
 */
export function allows(user: User | undefined, app: string | undefined, access: RouteAccess): boolean {
  if (access === "public") {
    return true;
  }
  if (user === undefined) {
    return false;
  }
  if (access === "user") {
    return true;
  }
  return access === "admin" ? user.admin : can(user, app, access);
}
