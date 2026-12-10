// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Store: Astra's local storage, the one API the rest of Astra uses for it
// (see spec/db.md). Opens {varDir}/astra.db and migrates it; SqlDb stays
// inside, and each kind of data has its own part, such as `users`.
//

import { join } from "node:path";
import type { Env } from "../env.ts";
import { migrations } from "./migrations.ts";
import { UserSessionStore } from "./user-session-store.ts";
import { SqlDb } from "./sql-db.ts";
import { UserStore } from "./user-store.ts";

export class Store {
  /** The database file. */
  readonly file: string;

  /** Astra's users. */
  readonly users: UserStore;

  /** Users' signed-in sessions. */
  readonly userSessions: UserSessionStore;

  readonly #db: SqlDb;

  /** Open the database in `env.varDir`, creating and migrating it as needed. */
  static open(env: Env): Store {
    const file = join(env.varDir, "astra.db");
    return new Store(file, SqlDb.open(file, migrations));
  }

  /** Ctor: use Store.open. */
  private constructor(file: string, db: SqlDb) {
    this.file = file;
    this.#db = db;
    this.users = new UserStore(db);
    this.userSessions = new UserSessionStore(db);
  }

  /** Return the schema version: the number of migration steps applied. */
  get version(): number {
    return this.#db.version;
  }

  /** Close the database. */
  close(): void {
    this.#db.close();
  }
}
