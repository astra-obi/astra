// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra UI: client side browser entry point
//

import type { Proj } from "@astra-obi/shared/proj";
import { el } from "./dom.ts";
import { Shell } from "./shell.ts";

export const AstraUi = {
  /** Boot Astra user interface. */
  async boot(root: HTMLElement): Promise<void> {

    // init shell
    const shell = new Shell(root);

    // TODO FIXIT: temp view; shows the proj once it loads in the background
    shell.content.replaceChildren("Loading...");
    loadProj().then(
      (proj) => {
        shell.setProjName(proj.name);
        showProj(shell.content, proj);
      },
      (err) => shell.content.replaceChildren(`Could not load the project: ${err.message}`),
    );
  },
};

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
