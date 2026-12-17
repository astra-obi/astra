// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// ListPage: a list, {kind}: every entity of the kind, each
// linking to its page
//

import type { Entity, EntityList } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { el } from "@astra-obi/client/dom";
import { type Data, loadData } from "../hello-app.ts";
import { breadcrumb, entityLink, isKind, kinds, typeName } from "../ui.ts";

export default class ListPage extends Page {
  /** The list's kind, from the path. */
  #kind!: EntityList;

  /** The data. */
  #data!: Data;

  override async load(): Promise<void> {
    if (!isKind(this.args.kind)) {
      this.notFound();
    }
    this.#kind = this.args.kind;
    this.setTitle(kinds[this.#kind]);
    this.#data = await loadData(this.cx);
  }

  render(): HTMLElement {
    const { proj, typeDefs } = this.#data;
    const kind = this.#kind;
    const list: Entity[] = proj[kind]().toArray();
    return el("div", {},
      breadcrumb(this.cx, proj, kinds[kind]),
      el("h1", {}, kinds[kind]),
      list.length === 0
        ? el("p", {}, "None")
        : el("table", { class: "list" },
            el("thead", {}, el("tr", {}, el("th", {}, "Name"), el("th", {}, "Type"), el("th", {}, "Id"))),
            el("tbody", {}, ...list.map((e) =>
              el("tr", {},
                el("td", {}, entityLink(this.cx, kind, e)),
                el("td", {}, typeName(typeDefs, kind, e.type)),
                el("td", {}, el("span", { class: "id" }, e.id)),
              ),
            )),
          ),
    );
  }
}
