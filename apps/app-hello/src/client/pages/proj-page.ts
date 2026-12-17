// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// ProjPage: hello's home, the project: its details, a link to
// each list with its count, and to the error page samples
//

import type { EntityList } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { Page } from "@astra-obi/client/page";
import { el } from "@astra-obi/client/dom";
import { loadData } from "../hello-app.ts";
import { entitySize, fields, kinds } from "../ui.ts";
import { errorSamples } from "./samples-page.ts";

export default class ProjPage extends Page {
  /** The project. */
  #proj!: Proj;

  override async load(): Promise<void> {
    this.#proj = (await loadData(this.cx)).proj;
  }

  render(): HTMLElement {
    const proj = this.#proj;
    const meta = proj.meta;
    return el("div", {},
      el("h1", {}, meta.name),
      fields([
        ["Id",        el("span", { class: "id" }, String(meta.id))],
        ["City",      meta.city],
        ["Area",      meta.area?.toLocaleString() ?? "-"],
        ["Time zone", meta.tz],
        ...Object.entries(kinds).map(([kind, label]): [string, Node] => [
          label,
          el("a", { href: this.cx.pageUrl(kind) }, `${entitySize(proj, kind as EntityList)} ${label.toLowerCase()}`),
        ]),
        ["Error pages", el("a", { href: this.cx.pageUrl("samples") }, `${errorSamples(this.cx).length} samples`)],
      ]),
    );
  }
}
