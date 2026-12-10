// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// A User for tests, without a store.
//

import type { User } from "../src/user.ts";

/** Return a user, with `fields` over plain defaults: no admin, read by default, no grants. */
export function user(fields: Partial<User> = {}): User {
  return {
    id: 1,
    username: "u",
    name: "U",
    email: undefined,
    admin: false,
    defaultLevel: "read",
    grants: {},
    created: new Date(0),
    ...fields,
  };
}
