// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// SqlDb
//

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";

/** Sql column value. */
export type SqlVal = null | number | bigint | string | Uint8Array;

/** Sql row struct. */
export type SqlRow = Record<string, SqlVal>;

/** Sql migration step. */
export type SqlMigration = readonly string[];

/** Result of sql execute. */
export interface SqlRunResult {
  /** The rows the statement changed. */
  changes: number;

  /** The rowid of the last row inserted. */
  lastInsertRowid: number;
}

export class SqlDb {
  /** The open SQLite connection. */
  readonly #db: DatabaseSync;

  /** Prepared statements, by SQL text, reused across calls. */
  readonly #statements = new Map<string, StatementSync>();

  /** Whether a transaction() is running. */
  #inTransaction = false;

  /**
   * Open the database at `file` (creating it, and its folder, if missing:
   * the folder readable only by this account),
   * apply its settings, and bring its schema up to date with `migrations`.
   * Throws if the database is newer than `migrations`.
   */
  static open(file: string, migrations: readonly SqlMigration[]): SqlDb {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const db = new SqlDb(new DatabaseSync(file));
    try {
      db.#exec("pragma journal_mode = wal");
      db.#exec("pragma foreign_keys = on");
      db.#exec("pragma busy_timeout = 5000");
      db.#migrate(file, migrations);
    } catch (err) {
      db.close();
      throw err;
    }
    return db;
  }

  /** Ctor: use SqlDb.open. */
  private constructor(db: DatabaseSync) {
    this.#db = db;
  }

  /** Return the schema version: the number of migration steps applied. */
  get version(): number {
    return Number(this.get("pragma user_version")?.user_version ?? 0);
  }

  /** Run a statement that changes data. */
  run(sql: string, ...params: SqlVal[]): SqlRunResult {
    const r = this.#prepare(sql).run(...params);
    return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  }

  /** Return the first row a query returns, or undefined if none. */
  get(sql: string, ...params: SqlVal[]): SqlRow | undefined {
    return this.#prepare(sql).get(...params) as SqlRow | undefined;
  }

  /** Return every row a query returns. */
  all(sql: string, ...params: SqlVal[]): SqlRow[] {
    return this.#prepare(sql).all(...params) as SqlRow[];
  }

  /**
   * Run `fn` in a transaction: commit if it returns, roll back if it throws.
   * Transactions do not nest.
   */
  transaction<T>(fn: () => T): T {
    if (this.#inTransaction) {
      throw new Error("sqldb: transactions do not nest");
    }
    this.#inTransaction = true;
    this.#exec("begin immediate");
    try {
      const result = fn();
      this.#exec("commit");
      return result;
    } catch (err) {
      this.#exec("rollback");
      throw err;
    } finally {
      this.#inTransaction = false;
    }
  }

  /** Close the database. */
  close(): void {
    this.#statements.clear();
    this.#db.close();
  }

  /** Apply the migration steps the database does not have yet, each in its own transaction. */
  #migrate(file: string, migrations: readonly SqlMigration[]): void {
    const from = this.version;
    if (from > migrations.length) {
      throw new Error(
        `database ${file} is at version ${from}, newer than this Astra (${migrations.length}): ` +
          "it was written by a newer Astra",
      );
    }
    for (let i = from; i < migrations.length; i++) {
      this.transaction(() => {
        for (const sql of migrations[i]) {
          this.#exec(sql);
        }
        this.#exec(`pragma user_version = ${i + 1}`);
      });
    }
  }

  /** Run SQL with no params and no result: settings, schema, transaction control. */
  #exec(sql: string): void {
    this.#db.exec(sql);
  }

  /** Return the prepared statement for `sql`, preparing it only once. */
  #prepare(sql: string): StatementSync {
    let stmt = this.#statements.get(sql);
    if (stmt === undefined) {
      stmt = this.#db.prepare(sql);
      this.#statements.set(sql, stmt);
    }
    return stmt;
  }
}
