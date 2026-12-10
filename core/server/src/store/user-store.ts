// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// UserStore: Astra's users (see spec/users.md). Holds every rule about them:
// usernames, passwords and their hashing, the first and last admin. Settings
// and the `astra user` command both go through it.
//

import { isAccessLevel, type AccessLevel } from "../access.ts";
import type { User } from "../user.ts";
import { hashPassword, verifyPassword } from "./password.ts";
import type { SqlDb, SqlRow } from "./sql-db.ts";

//////////////////////////////////////////////////////////////////////////
// UserStore
//////////////////////////////////////////////////////////////////////////

export class UserStore {
  /** Throw invalid-username if `username` breaks the username rule. */
  static checkUsername(username: string): void {
    checkUsername(username);
  }

  /** Return `name` trimmed, or throw invalid-name if it breaks the name rule. */
  static parseName(name: string): string {
    return parseName(name);
  }

  /** Return `email` trimmed, or null if empty; throw invalid-email if it is not an address. */
  static parseEmail(email: string): string | null {
    return parseEmail(email);
  }

  /** Throw weak-password if `password` breaks the password rule. */
  static checkPassword(password: string): void {
    checkPassword(password);
  }

  readonly #db: SqlDb;

  /** A hash to check against when a username is unknown, so it takes as long. */
  #dummyHash: Promise<string> | undefined;

  /** Ctor: use Store.open. */
  constructor(db: SqlDb) {
    this.#db = db;
  }

  /** Return number of users in this instance. */
  async count(): Promise<number> {
    return userCount(this.#db);
  }

  /** Return number of admins in this instance. */
  async countAdmins(): Promise<number> {
    return adminCount(this.#db);
  }

  /** Return every user, sorted by username. */
  async list(): Promise<User[]> {
    const grants = new Map<number, Record<string, AccessLevel>>();
    for (const g of this.#db.all("select user_id, app, level from user_grant order by app")) {
      const id = Number(g.user_id);
      grants.set(id, { ...grants.get(id), [String(g.app)]: g.level as AccessLevel });
    }
    return this.#db
      .all("select * from user order by username collate nocase")
      .map((row) => toUser(row, grants.get(Number(row.id)) ?? {}));
  }

  /** Return the user with `username`, in any case, or undefined if none. */
  async get(username: string): Promise<User | undefined> {
    const row = this.#row(username);
    return row === undefined ? undefined : this.#toUser(row);
  }

  /** Add a user. The first user must be an admin. */
  async add(opts: {
    username: string;
    password: string;
    name: string;
    email?: string;
    admin?: boolean;
  }): Promise<User> {
    const { username, password, admin = false } = opts;
    checkUsername(username);
    checkPassword(password);
    const name = parseName(opts.name);
    const email = parseEmail(opts.email);
    const hash = await hashPassword(password);
    this.#db.transaction(() => {
      if (!admin && userCount(this.#db) === 0) {
        throw new UserError("first-must-be-admin", "The first user must be an admin.");
      }
      if (this.#row(username) !== undefined) {
        throw new UserError("username-taken", `A user ${username} already exists.`);
      }
      checkEmailFree(this.#db, email, undefined);
      this.#db.run(
        "insert into user (username, name, email, password, admin, created) values (?, ?, ?, ?, ?, ?)",
        username,
        name,
        email,
        hash,
        admin ? 1 : 0,
        Date.now(),
      );
    });
    return this.#mustGet(username);
  }

  /** Change a user's name, email, admin, default level, or grants; what is omitted stays. */
  async update(
    username: string,
    changes: {
      name?: string;
      email?: string | null;
      admin?: boolean;
      defaultLevel?: AccessLevel | null;
      grants?: Record<string, AccessLevel>;
    },
  ): Promise<User> {
    const { admin, defaultLevel, grants } = changes;
    const name = changes.name === undefined ? undefined : parseName(changes.name);
    const email = changes.email === undefined ? undefined : parseEmail(changes.email);
    if (defaultLevel !== undefined && defaultLevel !== null && !isAccessLevel(defaultLevel)) {
      throw new UserError("invalid-grant", `Not a level: ${defaultLevel}.`);
    }
    for (const [app, level] of Object.entries(grants ?? {})) {
      if (app === "" || !isAccessLevel(level)) {
        throw new UserError("invalid-grant", `Not a grant: ${app} ${level}.`);
      }
    }
    this.#db.transaction(() => {
      const row = this.#mustRow(username);
      const id = Number(row.id);
      if (admin === false && row.admin === 1 && adminCount(this.#db) === 1) {
        throw new UserError("last-admin", "Astra must keep at least one admin.");
      }
      if (name !== undefined) {
        this.#db.run("update user set name = ? where id = ?", name, id);
      }
      if (email !== undefined) {
        checkEmailFree(this.#db, email, id);
        this.#db.run("update user set email = ? where id = ?", email, id);
      }
      if (admin !== undefined) {
        this.#db.run("update user set admin = ? where id = ?", admin ? 1 : 0, id);
      }
      if (defaultLevel !== undefined) {
        this.#db.run("update user set default_level = ? where id = ?", defaultLevel, id);
      }
      if (grants !== undefined) {
        this.#db.run("delete from user_grant where user_id = ?", id);
        for (const [app, level] of Object.entries(grants)) {
          this.#db.run("insert into user_grant (user_id, app, level) values (?, ?, ?)", id, app, level);
        }
      }
    });
    return this.#mustGet(username);
  }

  /** Set a user's password, and end all of their userSessions. */
  async setPassword(username: string, password: string): Promise<void> {
    checkPassword(password);
    this.#mustRow(username);
    const hash = await hashPassword(password);
    this.#db.transaction(() => {
      const id = Number(this.#mustRow(username).id);
      this.#db.run("update user set password = ? where id = ?", hash, id);
      this.#db.run("delete from user_session where user_id = ?", id);
    });
  }

  /** Delete a user, with their grants and userSessions. The last admin cannot be deleted. */
  async delete(username: string): Promise<void> {
    this.#db.transaction(() => {
      const row = this.#mustRow(username);
      if (row.admin === 1 && adminCount(this.#db) === 1) {
        throw new UserError("last-admin", "Astra must keep at least one admin.");
      }
      this.#db.run("delete from user where id = ?", row.id);
    });
  }

  /**
   * Authenticate a username and password: return the user if the password
   * is theirs, or undefined if not, or if there is no such user. An unknown
   * username still hashes the password, so it takes just as long, and the
   * time taken never tells whether the username exists.
   */
  async authenticate(username: string, password: string): Promise<User | undefined> {
    const row = this.#row(username);
    if (row === undefined) {
      this.#dummyHash ??= hashPassword("not a password");
      await verifyPassword(password, await this.#dummyHash);
      return undefined;
    }
    return (await verifyPassword(password, String(row.password))) ? this.#toUser(row) : undefined;
  }

  /** Return the user's row, or undefined if none. */
  #row(username: string): SqlRow | undefined {
    return this.#db.get("select * from user where username = ?", username);
  }

  /** Return the user's row, or throw not-found if none. */
  #mustRow(username: string): SqlRow {
    const row = this.#row(username);
    if (row === undefined) {
      throw new UserError("not-found", `No user ${username}.`);
    }
    return row;
  }

  /** Return the user, or throw not-found if none. */
  async #mustGet(username: string): Promise<User> {
    return this.#toUser(this.#mustRow(username));
  }

  /** Return a row as a User, with its grants. */
  #toUser(row: SqlRow): User {
    const grants: Record<string, AccessLevel> = {};
    for (const g of this.#db.all("select app, level from user_grant where user_id = ? order by app", row.id)) {
      grants[String(g.app)] = g.level as AccessLevel;
    }
    return toUser(row, grants);
  }
}

//////////////////////////////////////////////////////////////////////////
// Rules
//////////////////////////////////////////////////////////////////////////

/** Return a row and its grants as a User. */
function toUser(row: SqlRow, grants: Record<string, AccessLevel>): User {
  return {
    id: Number(row.id),
    username: String(row.username),
    name: String(row.name),
    email: row.email === null ? undefined : String(row.email),
    admin: row.admin === 1,
    defaultLevel: row.default_level === null ? undefined : (row.default_level as AccessLevel),
    grants,
    created: new Date(Number(row.created)),
  };
}

/** Return number of admins in this instance. */
function adminCount(db: SqlDb): number {
  return Number(db.get("select count(*) as n from user where admin = 1")?.n);
}

/** Return number of users in this instance. */
function userCount(db: SqlDb): number {
  return Number(db.get("select count(*) as n from user")?.n);
}

/** A username: 1 to 64 of ASCII letters, digits, . _ - +, with at most one @, not first or last. */
const USERNAME_REGEX = /^[A-Za-z0-9._+-]+(@[A-Za-z0-9._+-]+)?$/;

/** Throw invalid-username if `username` breaks the rule. */
function checkUsername(username: string): void {
  if (username.length > 64 || !USERNAME_REGEX.test(username)) {
    throw new UserError(
      "invalid-username",
      "A username is 1 to 64 characters of letters, digits, and . _ - +, with at most one @, not first or last.",
    );
  }
}

/** Return `name` trimmed, or throw invalid-name if it is empty or over 100 characters. */
function parseName(name: string): string {
  const n = name.trim();
  if (n === "") {
    throw new UserError("invalid-name", "A name cannot be empty.");
  }
  if ([...n].length > 100) {
    throw new UserError("invalid-name", "A name is at most 100 characters.");
  }
  return n;
}

/** An email: one @, with something on each side, and no spaces; at most 254 characters. */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+$/;

/**
 * Return `email` trimmed, or null if it is empty or omitted. Throw
 * invalid-email if it is not an address. Only the form is checked: nothing
 * is sent to it.
 */
function parseEmail(email: string | null | undefined): string | null {
  const e = email?.trim() ?? "";
  if (e === "") {
    return null;
  }
  if (e.length > 254 || !EMAIL_REGEX.test(e)) {
    throw new UserError("invalid-email", `Not an email address: ${e}.`);
  }
  return e;
}

/** Throw email-taken if another user (not `id`) has `email`, in any case. */
function checkEmailFree(db: SqlDb, email: string | null, id: number | undefined): void {
  if (email !== null && db.get("select 1 from user where email = ? and id is not ?", email, id ?? null)) {
    throw new UserError("email-taken", `Another user already has the email ${email}.`);
  }
}

/** Throw weak-password if `password` breaks the rule. */
function checkPassword(password: string): void {
  const len = [...password].length;
  if (len >= 15 || (len >= 8 && /[0-9]/.test(password) && /[a-z]/.test(password))) {
    return;
  }
  throw new UserError(
    "weak-password",
    "Make sure it's at least 15 characters OR at least 8 characters including a number and a lowercase letter.",
  );
}

//////////////////////////////////////////////////////////////////////////
// UserError
//////////////////////////////////////////////////////////////////////////

/** Why a change to users was refused. */
type UserErrorCode =
  | "invalid-username"
  | "weak-password"
  | "invalid-name"
  | "invalid-email"
  | "invalid-grant"
  | "username-taken"
  | "email-taken"
  | "not-found"
  | "first-must-be-admin"
  | "last-admin";

/** A change to users that breaks a rule. The message can be shown as is. */
export class UserError extends Error {
  readonly code: UserErrorCode;

  constructor(code: UserErrorCode, message: string) {
    super(message);
    this.name = "UserError";
    this.code = code;
  }
}