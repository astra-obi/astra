// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// UserSessionStore: users' signed-in sessions (see spec/users.md). A session
// is a random token, given to the browser once; the database keeps only its
// hash, so a copy of the database cannot sign anyone in. A session ends when
// it is ended, or after USER_SESSION_IDLE_MS unused.
//

import { createHash, randomBytes } from "node:crypto";
import type { SqlDb } from "./sql-db.ts";

/** How long a session lasts unused: 14 days. */
export const USER_SESSION_IDLE_MS = 14 * 24 * 60 * 60 * 1000;

/** How often a session's last use is written, at most: once a minute. */
const TOUCH_MS = 60 * 1000;

export class UserSessionStore {
  readonly #db: SqlDb;

  /** Ctor: use Store.open. */
  constructor(db: SqlDb) {
    this.#db = db;
  }

  /** Start a session for the user with `username`, and return its token. */
  async start(username: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    const user = this.#db.get("select id from user where username = ?", username);
    if (user === undefined) {
      throw new Error(`session: no user ${username}`);
    }
    this.#db.run(
      "insert into user_session (token, user_id, created, last_used) values (?, ?, ?, ?)",
      hashToken(token),
      user.id,
      now,
      now,
    );
    return token;
  }

  /**
   * Return the username of the session with `token`, or undefined if there is
   * none, or it has expired. Record the use, so the session lasts.
   */
  async check(token: string): Promise<string | undefined> {
    const now = Date.now();
    const row = this.#db.get(
      "select s.id, s.last_used, u.username from user_session s join user u on u.id = s.user_id where s.token = ?",
      hashToken(token),
    );
    if (row === undefined) {
      return undefined;
    }
    const lastUsed = Number(row.last_used);
    if (now - lastUsed >= USER_SESSION_IDLE_MS) {
      this.#db.run("delete from user_session where id = ?", row.id);
      return undefined;
    }
    if (now - lastUsed >= TOUCH_MS) {
      this.#db.run("update user_session set last_used = ? where id = ?", now, row.id);
    }
    return String(row.username);
  }

  /** End the session with `token`, if there is one. */
  async end(token: string): Promise<void> {
    this.#db.run("delete from user_session where token = ?", hashToken(token));
  }

  /** End all of the userSessions of the user with `username`. */
  async endAll(username: string): Promise<void> {
    this.#db.run("delete from user_session where user_id in (select id from user where username = ?)", username);
  }

  /** Delete the userSessions that have expired, and return how many. */
  async prune(): Promise<number> {
    return this.#db.run("delete from user_session where last_used <= ?", Date.now() - USER_SESSION_IDLE_MS).changes;
  }
}

/** Return the hash a token is kept as: SHA-256, in hex. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
