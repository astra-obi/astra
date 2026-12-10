// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// `astra user {action}`: manage users from the machine Astra runs on
// (see spec/users.md). Placeholders for now: each action says what it will do.
//

import type { Log } from "@astra-obi/server/log";

const usage = `usage:
  astra user add {username} [--admin]    asks for the password twice
  astra user delete {username}           refuses the last admin
  astra user password {username}         sets a new password, ends their sessions
  astra user list                        username, name, admin`;

/**
 * Run `astra user` with the arguments after "user". Resolves to the exit
 * code: 0 done, 2 a usage error.
 */
export async function userCmd(args: string[], log: Log): Promise<number> {
  const [action, ...rest] = args;
  switch (action) {
    case "add":
    case "delete":
    case "password":
    case "list":
      log.info(`user ${[action, ...rest].join(" ")}: placeholder, not built yet`);
      return 0;
    case undefined:
    case "help":
      console.log(usage);
      return action === undefined ? 2 : 0;
    default:
      log.err(`user: unknown action: ${action}`);
      console.error(usage);
      return 2;
  }
}
