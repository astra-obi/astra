// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra UI: client side browser entry point
//

import { Proj } from "@astra-obi/shared/proj";
import { type ClientContext, readClientContext } from "./client-context.ts";
import { ExtClient } from "./ext-client.ts";
import type { ExtInfo } from "./ext-info.ts";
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

    // load and start each ext's client side
    const clients = await loadExts(cx.exts);
    logBoot(cx, clients);

    // the apps, by ext id
    const apps = new Map<string, RouterApp>();
    for (const client of clients) {
      try {
        const app = client.app();
        if (app !== undefined) {
          apps.set(client.ext.id, { client, app });
        }
      } catch (err) {
        console.error(`astra: ext ${client.ext.id}: app failed`, err);
      }
    }
    shell.setApps([...apps].map(([id, { app }]) => ({ id, label: app.label })));

    // show the page for the URL
    new Router(shell, apps).show();
  },
};

/**
 * Load each ext's client module, construct its ExtClient, and start it. An
 * ext that fails is reported and skipped, so one ext cannot stop the UI.
 */
async function loadExts(exts: readonly ExtInfo[]): Promise<ExtClient[]> {
  const clients: ExtClient[] = [];
  for (const ext of exts) {
    if (ext.clientJs === undefined) {
      continue;
    }
    try {
      const mod = await import(ext.clientJs);
      const cls: unknown = mod.default;
      if (typeof cls !== "function" || !(cls === ExtClient || cls.prototype instanceof ExtClient)) {
        throw new Error(`${ext.clientJs} must default-export a class that extends ExtClient`);
      }
      const client = new (cls as typeof ExtClient)(ext);
      await client.onStart();
      clients.push(client);
    } catch (err) {
      console.error(`astra: ext ${ext.id}: client failed to start`, err);
    }
  }
  return clients;
}

/** Log Astra's version and its exts to the console: nothing sensitive, all of it is in the page. */
function logBoot(cx: ClientContext, clients: readonly ExtClient[]): void {
  const started = new Set(clients.map((c) => c.ext.id));
  const width = Math.max(0, ...cx.exts.map((e) => e.id.length));
  console.group(`Astra ${cx.version}: ${cx.exts.length} exts`);
  for (const ext of cx.exts) {
    const client = ext.clientJs === undefined ? "no client" : started.has(ext.id) ? "client started" : "client failed";
    console.info(`${ext.id.padEnd(width)}  ${ext.version}  ${client}`);
  }
  console.groupEnd();
}

/** Read the current proj from the server. */
async function loadProj(): Promise<Proj> {
  return new Proj(await fetchJson(projDataUrl()));
}

await AstraUi.boot(document.body);
