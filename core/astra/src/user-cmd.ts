// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// `astra user {action}`: manage users from the machine Astra runs on (see
// spec/users.md). This is the command line around UserStore: arguments,
// prompts, output, exit codes. The rules are UserStore's.
//
// It takes no options, only words, so `npm run astra user ...` passes through
// npm as is: npm keeps any --option before a `--` for itself.
//

import type { Env } from "@astra-obi/server/internal/env";
import type { Log } from "@astra-obi/server/log";
import { Store } from "@astra-obi/server/internal/store/store";
import { UserError, UserStore } from "@astra-obi/server/internal/store/user-store";
import { ask, askHidden, confirm, isInteractive } from "./prompt.ts";

const usage = `usage:
  astra user add                   asks for each detail, then confirms
  astra user delete {username}     refuses the last admin
  astra user password {username}   sets a new password
  astra user list                  username, name, email, admin`;

/** An action: what it takes, and what it does. */
interface Action {
  /** Whether it takes a username. */
  username: boolean;

  /** Whether it asks questions, and so needs a terminal. */
  prompts: boolean;

  /** Do it, logging what was done. */
  run: (users: UserStore, username: string, log: Log) => Promise<void>;
}

const actions: Record<string, Action> = {
  add:      { username: false, prompts: true,  run: add },
  delete:   { username: true,  prompts: true,  run: del },
  password: { username: true,  prompts: true,  run: password },
  list:     { username: false, prompts: false, run: list },
};

/**
 * Run `astra user` with the arguments after "user", and return the exit code:
 * 0 done, 1 refused or failed, 2 a usage error.
 */
export async function userCmd(argv: string[], env: Env, log: Log): Promise<number> {
  const [name, ...rest] = argv;
  if (name === undefined || name === "help") {
    console.log(usage);
    return name === undefined ? 2 : 0;
  }

  // check the action and its arguments
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined;
  const option = argv.find((a) => a.startsWith("-"));
  const problem =
    option !== undefined                  ? `takes no options: ${option}` :
    action === undefined                  ? `unknown action: ${name}` :
    action.username && rest.length !== 1  ? "expected one username" :
    !action.username && rest.length !== 0 ? "takes no arguments" :
    undefined;
  if (action === undefined || problem !== undefined) {
    log.err(action === undefined ? `user: ${problem}` : `user ${name}: ${problem}`);
    console.error(usage);
    return 2;
  }
  if (action.prompts && !isInteractive()) {
    log.err(`user ${name}: needs a terminal, to ask its questions`);
    return 1;
  }

  // run it
  const store = Store.open(env);
  try {
    await action.run(store.users, rest[0] ?? "", log);
    return 0;
  } catch (err) {
    if (err instanceof UserError || err instanceof Refused) {
      log.err(`user ${name}: ${err.message}`);
    } else {
      log.err(`user ${name} failed`, err);
    }
    return 1;
  } finally {
    store.close();
  }
}

/** Add a user: ask for each detail, checking each as it is given, then confirm. */
async function add(users: UserStore, _username: string, log: Log): Promise<void> {
  const first = (await users.count()) === 0;
  const username = await askValid(log, () => ask("Username: "), async (u) => {
    UserStore.checkUsername(u);
    const existing = await users.get(u);
    if (existing !== undefined) {
      throw new Refused(`A user ${existing.username} already exists.`);
    }
    return u;
  });
  const name = await askValid(log, () => ask(`Name [${username}]: `, username), UserStore.parseName);
  const email = await askValid(log, () => ask("Email (optional): "), UserStore.parseEmail);
  let admin = true;
  if (first) {
    console.log("The first user is an admin.");
  } else {
    admin = await confirm("Admin?");
  }
  const pw = await askNewPassword(log);

  console.log();
  log.props("new user", { username, name, email: email ?? "-", admin: admin ? "yes" : "no" });
  if (!(await confirm("Add this user?", true))) {
    log.info("not added");
    return;
  }
  const user = await users.add({ username, name, email: email ?? "", password: pw, admin });
  log.ok(`added user ${user.username}${user.admin ? " (admin)" : ""}`);
}

/** Delete a user, once confirmed. */
async function del(users: UserStore, username: string, log: Log): Promise<void> {
  const user = await mustGet(users, username);
  if (user.admin && (await users.list()).filter((u) => u.admin).length === 1) {
    throw new Refused(`${user.username} is the last admin: Astra must keep at least one.`);
  }
  if (!(await confirm(`Delete user ${user.username} (${user.name})?`))) {
    log.info("not deleted");
    return;
  }
  await users.delete(username);
  log.ok(`deleted user ${user.username}`);
}

/** Set a user's password, asking for it twice. */
async function password(users: UserStore, username: string, log: Log): Promise<void> {
  const user = await mustGet(users, username);
  await users.setPassword(username, await askNewPassword(log));
  log.ok(`set password for ${user.username}`);
}

/** List the users, one per line, in aligned columns. */
async function list(users: UserStore): Promise<void> {
  const all = await users.list();
  if (all.length === 0) {
    console.log("no users: add the first admin with: astra user add");
    return;
  }
  const rows = [
    ["USERNAME", "NAME", "EMAIL", "ADMIN"],
    ...all.map((u) => [u.username, u.name, u.email ?? "", u.admin ? "yes" : ""]),
  ];
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  for (const r of rows) {
    console.log(r.map((cell, i) => cell.padEnd(widths[i])).join("  ").trimEnd());
  }
}

/** Return the user, or throw if there is none. */
async function mustGet(users: UserStore, username: string) {
  const user = await users.get(username);
  if (user === undefined) {
    throw new Refused(`No user ${username}.`);
  }
  return user;
}

/** Ask for a new password, then again; ask again until it is strong and the two match. */
async function askNewPassword(log: Log): Promise<string> {
  for (;;) {
    const pw = await askValid(log, () => askHidden("Password: "), (p) => {
      UserStore.checkPassword(p);
      return p;
    });
    if ((await askHidden("Password again: ")) === pw) {
      return pw;
    }
    log.err("The passwords do not match.");
  }
}

/**
 * Ask with `question` until `parse` accepts the answer, and return what it
 * returns. A refusal is shown, and asked again; any other error is thrown.
 */
async function askValid<T>(log: Log, question: () => Promise<string>, parse: (answer: string) => T | Promise<T>): Promise<T> {
  for (;;) {
    try {
      return await parse(await question());
    } catch (err) {
      if (!(err instanceof UserError || err instanceof Refused)) {
        throw err;
      }
      log.err(err.message);
    }
  }
}

/** A refusal by the command itself, before UserStore is asked. The message can be shown as is. */
class Refused extends Error {}
