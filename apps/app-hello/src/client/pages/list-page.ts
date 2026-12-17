// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Entity, EntityList } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";
import { breadcrumb, entityLink, isKind, kinds, typeName } from "../ui.ts";

//////////////////////////////////////////////////////////////////////////
// ListPage
//////////////////////////////////////////////////////////////////////////

/**
 * A list, {kind}: every entity of the kind, each linking to its
 * page.
 */
export default class ListPage extends Page {

  /** The list's kind, from the path. */
  #kind!: EntityList;

  override async load(): Promise<void> {
    if (!isKind(this.args.kind)) {
      this.notFound();
    }
    this.#kind = this.args.kind;
    this.setTitle(kinds[this.#kind]);
  }

  render(): HTMLElement {
    const proj = this.cx.proj();
    const typeDefs = this.cx.typeDefs();
    const kind = this.#kind;
    const list: Entity[] = proj[kind]().toArray();

    const rows = list.map((e) => html`
      <tr>
        <td>${entityLink(this.cx, kind, e)}</td>
        <td>${typeName(typeDefs, kind, e.type)}</td>
        <td><span class="id">${e.id}</span></td>
      </tr>`);

    const table = list.length === 0
      ? html`<p>None</p>`
      : html`
        <table class="list">
          <thead><tr><th>Name</th><th>Type</th><th>Id</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>`;

    return html`
      <div>
        ${breadcrumb(this.cx, proj, kinds[kind])}
        <h1>${kinds[kind]}</h1>
        ${table}
      </div>`;
  }

}
