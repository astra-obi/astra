// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { EntityList } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";
import { entitySize, kinds } from "../ui.ts";
import { errorSamples } from "./samples-page.ts";

//////////////////////////////////////////////////////////////////////////
// ProjPage
//////////////////////////////////////////////////////////////////////////

export default class ProjPage extends Page {

  render(): HTMLElement {
    const proj = this.cx.proj();
    const meta = proj.meta;

    const lists = Object.entries(kinds).map(([kind, label]) => html`
      <tr>
        <th>${label}</th>
        <td><a href="${this.cx.pageUrl(kind)}">${entitySize(proj, kind as EntityList)} ${label.toLowerCase()}</a></td>
      </tr>`);

    return html`
      <div>
        <h1>${meta.name}</h1>
        <table class="fields">
          <tbody>
            <tr><th>Id</th>        <td><span class="id">${meta.id}</span></td></tr>
            <tr><th>City</th>      <td>${meta.city}</td></tr>
            <tr><th>Area</th>      <td>${meta.area?.toLocaleString() ?? "-"}</td></tr>
            <tr><th>Time zone</th> <td>${meta.tz}</td></tr>
            ${lists}
            <tr>
              <th>Error pages</th>
              <td><a href="${this.cx.pageUrl("samples")}">${errorSamples(this.cx).length} samples</a></td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }

}
