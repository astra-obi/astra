// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "./app.ts";
import type { AppInfo } from "./app-info.ts";
import { Router, type RouterApp } from "./router.ts";
import { Session } from "./session.ts";
import { fetchJson } from "./fetch-json.ts";
import { type ProjChoice, Shell } from "./shell.ts";
import { currentProjId } from "./urls.ts";

//////////////////////////////////////////////////////////////////////////
// AppInfo
//////////////////////////////////////////////////////////////////////////

export const AstraUi = {
  /** Boot Astra user interface. */
  async boot(root: HTMLElement): Promise<void> {

    // read the session the server wrote into the page
    const session = Session.read();

    // init shell; the proj name fills in once it loads in the background
    const shell = new Shell(root, session.user, session.brand, session.liveStatus);
    session.proj().then(
      (proj) => shell.setProjName(proj.meta.name),
      (err) => console.error("astra: could not load the project", err),
    );

    // the projects to move to, for the project menu
    fetchJson<ProjChoice[]>("/data/projs").then(
      (projs) => shell.setProjs(projs, currentProjId()),
      (err) => console.error("astra: could not load the projects", err),
    );

    // load and start each app's client side
    const clients = await loadApps(session.apps);
    logBoot(session, clients);

    // the apps, by app id
    const apps = new Map<string, RouterApp>();
    for (const client of clients) {
      try {
        const routes = client.routes();
        if (routes.length > 0) {
          apps.set(client.info.id, { app: client, routes });
        }
      } catch (err) {
        console.error(`astra: app ${client.info.id}: routes failed`, err);
      }
    }
    shell.setApps([...apps].map(([id, { app }]) => ({ id, label: app.info.name, icon: app.info.icon })));

    // show the page for the URL
    new Router(shell, session, apps).show();
  },
};

/**
 * Load each app's client module, construct its App, and start it. An
 * app that fails is reported and skipped, so one app cannot stop the UI.
 */
async function loadApps(apps: readonly AppInfo[]): Promise<App[]> {
  const clients: App[] = [];
  for (const app of apps) {
    try {
      const mod = await import(app.appJs);
      const cls: unknown = mod.default;
      if (typeof cls !== "function" || !(cls === App || cls.prototype instanceof App)) {
        throw new Error(`${app.appJs} must default-export a class that extends App`);
      }
      const client = new (cls as typeof App)(app);
      await client.onStart();
      clients.push(client);
    } catch (err) {
      console.error(`astra: app ${app.id}: client failed to start`, err);
    }
  }
  return clients;
}

/** Log Astra's version and its apps to the console: nothing sensitive, all of it is in the page. */
function logBoot(session: Session, clients: readonly App[]): void {
  const started = new Set(clients.map((c) => c.info.id));
  const width = Math.max(0, ...session.apps.map((e) => e.id.length));
  console.group(`Astra ${session.version}: ${session.apps.length} apps`);
  for (const app of session.apps) {
    const status = started.has(app.id) ? "started" : "failed";
    console.info(`${app.id.padEnd(width)}  ${app.version}  ${status}`);
  }
  console.groupEnd();
}


await AstraUi.boot(document.body);
