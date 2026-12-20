// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astrad server daemon:
//
//   start()  open the database, load the apps astra.json lists, start them,
//            then serve the root mod over HTTP
//   stop()   close the httpd, finishing the requests in flight, stop the
//            apps in reverse order, then close the database
//
// Process concerns (signals, exit codes) stay with the caller.
//

import { Auth } from "./auth.ts";
import { Brand } from "./brand.ts";
import { Crond } from "./crond.ts";
import type { AppDef } from "./app-def.ts";
import { loadApp } from "./app-load.ts";
import { type Httpd, serve } from "./httpd.ts";
import { RootMod } from "./root-mod.ts";
import type { CoreContext } from "./core-context.ts";
import { Store } from "./store/store.ts";

/** How often expired sessions are deleted: hourly. A stale cookie is refused anyway. */
const PRUNE_MS = 60 * 60 * 1000;

export class Astrad {
  /** What this daemon runs with: its CoreContext. */
  readonly cx: CoreContext;

  /** Apps for this daemon, loaded by start(), in astra.json order. */
  get apps(): readonly AppDef[] {
    return this.#apps;
  }

  #apps: AppDef[] = [];

  /** Local storage for this daemon (never on cx). */
  #store: Store | undefined;

  /** Httpd instance for this daemon. */
  #httpd: Httpd | undefined;

  /** Background jobs for this daemon. */
  #crond: Crond | undefined;

  /** Name and artwork marking every page, from astra.json. */
  readonly brand: Brand;

  /** Ctor. */
  constructor(cx: CoreContext) {
    this.cx = cx;
    this.brand = Brand.of(cx.config.brand);
  }

  /**
   * Start: load the apps and start them, then serve Astra over HTTP. Resolves
   * once it is listening; throws if an app will not load or start.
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
      appDir: env.appDir,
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

    // read the projects: one that cannot be read now is tried
    // again later; until then, Astra says so when asked for it
    const projs = await this.cx.projs.load();
    log.props("projs", projs.map((p) => [String(p.meta.id), p.meta.name] as const));

    // load apps
    const apps: AppDef[] = [];
    for (const id of config.apps) {
      apps.push(await loadApp(env.appDir, id, log));
    }
    this.#apps = apps;
    log.props("apps", Object.fromEntries(apps.map((e) => [e.id, `${e.version}  ${e.name}`])));

    // start apps, in order
    for (const app of apps) {
      await app.server.onStart();
    }

    // setup cron jobs
    const crond = new Crond(log);
    crond.every("prune sessions", PRUNE_MS, () => store.userSessions.prune());
    this.#crond = crond;

    // start httpd
    this.#httpd = await serve({ host, port, mod: new RootMod(this, new Auth(store, { brand: this.brand })) });
    log.ok(`listening on http://${host}:${port}`);
  }

  /** Stop: close the httpd, once the requests in flight finish, then stop the apps. */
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

    // stop apps, in reverse: one failing must not keep the others from stopping
    for (const app of this.#apps.toReversed()) {
      try {
        await app.server.onStop();
      } catch (err) {
        this.cx.log.err(`app ${app.id}: onStop failed`, err);
      }
    }

    // close database store last
    this.#store?.close();
    this.#store = undefined;
  }
}
