// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra UI: client side browser entry point
//

import type { Proj } from "@astra-obi/shared/proj";

export const AstraUi = {
  /** Boot Astra user interface. */
  async boot(root: HTMLElement): Promise<void> {
    // TODO FIXIT: temp page; shows the proj once it loads in the background
    root.replaceChildren("Loading...");
    loadProj().then(
      (proj) => showProj(root, proj),
      (err) => root.replaceChildren(`Could not load the project: ${err.message}`),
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

function showProj(root: HTMLElement, proj: Proj): void {
  const h1 = document.createElement("h1");
  h1.textContent = proj.name;
  const dl = document.createElement("dl");
  for (const [name, value] of [
    ["Id", proj.id],
    ["City", proj.city],
    ["Area", proj.area],
    ["Time zone", proj.tz],
  ]) {
    const dt = document.createElement("dt");
    dt.textContent = String(name);
    const dd = document.createElement("dd");
    dd.textContent = String(value);
    dl.append(dt, dd);
  }
  root.replaceChildren(h1, dl);
}

await AstraUi.boot(document.body);
