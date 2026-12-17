// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { EntityList } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { el } from "@astra-obi/client/dom";
import { entitySize, fields, kinds } from "../ui.ts";
import { errorSamples } from "./samples-page.ts";

//////////////////////////////////////////////////////////////////////////
// ProjPage
//////////////////////////////////////////////////////////////////////////

export default class ProjPage extends Page {
  render(): HTMLElement {
    const proj = this.cx.proj();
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
