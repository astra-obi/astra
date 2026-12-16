// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ListPage: a list, {kind}: every entity of the kind, each
// linking to its page
//

import type { Entity, EntityList } from "@astra-obi/shared/model";
import { AppPage } from "@astra-obi/client/app-page";
import { type Child, el } from "@astra-obi/client/dom";
import type HelloClient from "../hello-client.ts";
import type { Data } from "../hello-client.ts";
import { breadcrumb, entityLink, isKind, kinds, typeName } from "../ui.ts";

export default class ListPage extends AppPage<HelloClient> {
  /** The list's kind, from the path. */
  #kind!: EntityList;

  /** The data. */
  #data!: Data;

  override async load(): Promise<void> {
    if (!isKind(this.args.kind)) {
      this.notFound();
    }
    this.#kind = this.args.kind;
    this.#data = await this.client.data();
  }

  title(): string {
    return kinds[this.#kind];
  }

  render(): Child[] {
    const { proj, typeDefs } = this.#data;
    const kind = this.#kind;
    const list: Entity[] = proj[kind]().toArray();
    return [
      breadcrumb(this.client, proj, kinds[kind]),
      el("h1", {}, kinds[kind]),
      list.length === 0
        ? el("p", {}, "None")
        : el("table", { class: "list" },
            el("thead", {}, el("tr", {}, el("th", {}, "Name"), el("th", {}, "Type"), el("th", {}, "Id"))),
            el("tbody", {}, ...list.map((e) =>
              el("tr", {},
                el("td", {}, entityLink(this.client, kind, e)),
                el("td", {}, typeName(typeDefs, kind, e.type)),
                el("td", {}, el("span", { class: "id" }, e.id)),
              ),
            )),
          ),
    ];
  }
}
