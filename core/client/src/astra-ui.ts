// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra UI: client side browser entry point
//

import { Proj } from "@astra-obi/shared/proj";
import { type ClientContext, readClientContext } from "./client-context.ts";
import { App } from "./app.ts";
import type { AppInfo } from "./app-info.ts";
import { fetchJson } from "./fetch-json.ts";
import { Router, type RouterApp } from "./router.ts";
import { Shell } from "./shell.ts";
import { projDataUrl } from "./urls.ts";

export const AstraUi = {
  /** Boot Astra user interface. */
  async boot(root: HTMLElement): Promise<void> {

    // read the client context the server wrote into the page
    const cx = readClientContext();

    // init shell; the proj name fills in once it loads in the background
    const shell = new Shell(root, cx.user);
    loadProj().then(
      (proj) => shell.setProjName(proj.meta.name),
      (err) => console.error("astra: could not load the project", err),
    );

    // load and start each app's client side
    const clients = await loadApps(cx.apps);
    logBoot(cx, clients);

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
    shell.setApps([...apps].map(([id, { app }]) => ({ id, label: app.info.name })));

    // show the page for the URL
    new Router(shell, apps).show();
  },
};

/**
 * Load each app's client module, construct its App, and start it. An
 * app that fails is reported and skipped, so one app cannot stop the UI.
 */
async function loadApps(apps: readonly AppInfo[]): Promise<App[]> {
  const clients: App[] = [];
  for (const app of apps) {
    if (app.appJs === undefined) {
      continue;
    }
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
function logBoot(cx: ClientContext, clients: readonly App[]): void {
  const started = new Set(clients.map((c) => c.info.id));
  const width = Math.max(0, ...cx.apps.map((e) => e.id.length));
  console.group(`Astra ${cx.version}: ${cx.apps.length} apps`);
  for (const app of cx.apps) {
    const client = app.appJs === undefined ? "no client" : started.has(app.id) ? "client started" : "client failed";
    console.info(`${app.id.padEnd(width)}  ${app.version}  ${client}`);
  }
  console.groupEnd();
}

/** Read the current proj from the server. */
async function loadProj(): Promise<Proj> {
  return new Proj(await fetchJson(projDataUrl()));
}

await AstraUi.boot(document.body);
