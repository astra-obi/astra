// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astrad server daemon:
//
//   start()  open the database, load the exts astra.json lists, start them,
//            then serve the root mod over HTTP
//   stop()   close the httpd, finishing the requests in flight, stop the
//            exts in reverse order, then close the database
//
// Process concerns (signals, exit codes) stay with the caller.
//

import { join } from "node:path";
import type { Ext } from "./ext.ts";
import { loadExt } from "./ext-load.ts";
import { type Httpd, serve } from "./httpd.ts";
import { migrations } from "./migrations.ts";
import { RootMod } from "./root-mod.ts";
import type { ServerContext } from "./server-context.ts";
import { SqlDb } from "./sql-db.ts";

export class Astrad {
  /** What this daemon runs with: env, config, log, secrets, dx. */
  readonly cx: ServerContext;

  /** Exts for this daemon, loaded by start(), in astra.json order. */
  get exts(): readonly Ext[] {
    return this.#exts;
  }

  #exts: Ext[] = [];

  /** Local sqlite database for this daemon. */
  #db: SqlDb | undefined;

  /** Httpd instance for this daemon. */
  #httpd: Httpd | undefined;

  /** Ctor. */
  constructor(cx: ServerContext) {
    this.cx = cx;
  }

  /**
   * Start: load the exts and start them, then serve Astra over HTTP. Resolves
   * once it is listening; throws if an ext will not load or start.
   */
  async start(): Promise<void> {
    if (this.#httpd !== undefined) {
      throw new Error("astrad already started");
    }
    const { env, config, log } = this.cx;
    const { host, port } = config;
    log.props("env", {
      version: this.cx.version,
      homeDir: env.homeDir,
      extDir: env.extDir,
      varDir: env.varDir,
    });

    // open database
    const dbFile = join(env.varDir, "astra.db");
    this.#db = SqlDb.open(dbFile, migrations);
    log.props("db", { file: dbFile, version: String(this.#db.version) });

    // load exts
    const exts: Ext[] = [];
    for (const id of config.exts) {
      exts.push(await loadExt(env.extDir, id, this.cx));
    }
    this.#exts = exts;
    log.props("exts", Object.fromEntries(exts.map((e) => [e.id, `${e.version}  ${e.name}`])));

    // start exts, in order
    for (const ext of exts) {
      await ext.server.onStart();
    }

    // start httpd
    this.#httpd = await serve({ host, port, mod: new RootMod(this) });
    log.ok(`listening on http://${host}:${port}`);
  }

  /** Stop: close the httpd, once the requests in flight finish, then stop the exts. */
  async stop(): Promise<void> {
    const httpd = this.#httpd;
    if (httpd === undefined) {
      return;
    }
    this.#httpd = undefined;
    await httpd.close();

    // stop exts, in reverse: one failing must not keep the others from stopping
    for (const ext of this.#exts.toReversed()) {
      try {
        await ext.server.onStop();
      } catch (err) {
        this.cx.log.err(`ext ${ext.id}: onStop failed`, err);
      }
    }

    // close database, last
    this.#db?.close();
    this.#db = undefined;
  }
}
