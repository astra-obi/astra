// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra UI: client side browser entry point
//

import type { Proj } from "@astra-obi/shared/proj";
import { type ExtInfo, readClientContext } from "./client-context.ts";
import { el } from "./dom.ts";
import { ExtClient } from "./ext-client.ts";
import { Shell } from "./shell.ts";

export const AstraUi = {
  /** Boot Astra user interface. */
  async boot(root: HTMLElement): Promise<void> {

    // read the client context the server wrote into the page
    const cx = readClientContext();

    // init shell
    const shell = new Shell(root);

    // TODO FIXIT: temp view; shows the proj once it loads in the background
    shell.content.replaceChildren("Loading...");
    const projLoad = loadProj();

    // load and start each ext's client side, while the proj loads
    await loadExts(cx.exts);

    projLoad.then(
      (proj) => {
        shell.setProjName(proj.name);
        showProj(shell.content, proj);
      },
      (err) => shell.content.replaceChildren(`Could not load the project: ${err.message}`),
    );
  },
};

/**
 * Load each ext's client module, construct its ExtClient, and start it. An
 * ext that fails is reported and skipped, so one ext cannot stop the UI.
 */
async function loadExts(exts: readonly ExtInfo[]): Promise<ExtClient[]> {
  const clients: ExtClient[] = [];
  for (const ext of exts) {
    if (ext.client === undefined) {
      continue;
    }
    try {
      const mod = await import(ext.client);
      const cls: unknown = mod.default;
      if (typeof cls !== "function" || !(cls === ExtClient || cls.prototype instanceof ExtClient)) {
        throw new Error(`${ext.client} must default-export a class that extends ExtClient`);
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

/** Read the proj from the server. */
async function loadProj(): Promise<Proj> {
  const res = await fetch("/data/proj");
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText}`);
  }
  return res.json();
}

function showProj(content: HTMLElement, proj: Proj): void {
  const fields: [string, string | number][] = [
    ["Id", proj.id],
    ["City", proj.city],
    ["Area", proj.area],
    ["Time zone", proj.tz],
  ];
  content.replaceChildren(
    el("h1", {}, proj.name),
    el("dl", {}, ...fields.flatMap(([name, value]) => [el("dt", {}, name), el("dd", {}, String(value))])),
  );
}

await AstraUi.boot(document.body);
