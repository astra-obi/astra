// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// User: an Astra user (see spec/users.md). UserStore keeps them.
//

import type { AccessLevel } from "./access.ts";

/** A user. Never carries the password, or its hash. */
export interface User {
  /** The user's id in the database. */
  id: number;

  /** What they sign in with, as entered. */
  username: string;

  /** The name Astra shows. */
  name: string;

  /** Their email address, if known; unique when set. Not used by Astra yet. */
  email: string | undefined;

  /** Whether they are an admin. */
  admin: boolean;

  /** Their level on core data and apps not in `grants`; undefined: none. */
  defaultLevel: AccessLevel | undefined;

  /** Their level on each app, by app id. */
  grants: Readonly<Record<string, AccessLevel>>;

  /** When they were added. */
  created: Date;
}
