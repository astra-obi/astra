// Copyright (c) Novant, LLC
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

import { Auth } from "./auth.ts";
import { Crond } from "./crond.ts";
import type { Ext } from "./ext.ts";
import { loadExt } from "./ext-load.ts";
import { type Httpd, serve } from "./httpd.ts";
import { RootMod } from "./root-mod.ts";
import type { CoreContext } from "./core-context.ts";
import type { ServerContext } from "./server-context.ts";
import { Store } from "./store/store.ts";

/** How often expired sessions are deleted: hourly. A stale cookie is refused anyway. */
const PRUNE_MS = 60 * 60 * 1000;

export class Astrad {
  /** What this daemon runs with: its CoreContext. */
  readonly cx: CoreContext;

  /**
   * What each ext's server side gets: the context of the dx's
   * project, the one Astra serves.
   */
  readonly extCx: ServerContext;

  /** Exts for this daemon, loaded by start(), in astra.json order. */
  get exts(): readonly Ext[] {
    return this.#exts;
  }

  #exts: Ext[] = [];

  /** Local storage for this daemon (never on cx). */
  #store: Store | undefined;

  /** Httpd instance for this daemon. */
  #httpd: Httpd | undefined;

  /** Background jobs for this daemon. */
  #crond: Crond | undefined;

  /** Ctor. */
  constructor(cx: CoreContext) {
    this.cx = cx;
    this.extCx = { version: cx.version, log: cx.log, proj: () => cx.projs.proj() };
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

    // open local database store
    const store = Store.open(env);
    this.#store = store;
    log.props("db", { file: store.file, version: String(store.version) });

    // a running Astra always has an admin (see spec/users.md)
    if ((await store.users.countAdmins()) === 0) {
      store.close();
      this.#store = undefined;
      throw new Error(
        "no admin user; add the first admin with:\n" +
          "  astra user add            (installed)\n" +
          "  npm run astra user add    (from source)",
      );
    }

    // read the project: if it cannot be read now, Astra still
    // starts, and says so to whoever asks for it until it can
    const proj = await this.cx.projs.load();
    if (proj !== undefined) {
      log.props("proj", { id: String(proj.meta.id), name: proj.meta.name });
    }

    // load exts
    const exts: Ext[] = [];
    for (const id of config.exts) {
      exts.push(await loadExt(env.extDir, id, this.extCx));
    }
    this.#exts = exts;
    log.props("exts", Object.fromEntries(exts.map((e) => [e.id, `${e.version}  ${e.name}`])));

    // start exts, in order
    for (const ext of exts) {
      await ext.server.onStart();
    }

    // setup cron jobs
    const crond = new Crond(log);
    crond.every("prune sessions", PRUNE_MS, () => store.userSessions.prune());
    this.#crond = crond;

    // start httpd
    this.#httpd = await serve({ host, port, mod: new RootMod(this, new Auth(store)) });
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

    // stop cron jobs, before what they use stops
    this.#crond?.stop();
    this.#crond = undefined;

    // stop exts, in reverse: one failing must not keep the others from stopping
    for (const ext of this.#exts.toReversed()) {
      try {
        await ext.server.onStop();
      } catch (err) {
        this.cx.log.err(`ext ${ext.id}: onStop failed`, err);
      }
    }

    // close database store last
    this.#store?.close();
    this.#store = undefined;
  }
}
