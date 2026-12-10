// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Hello ext, client side: an app that browses the project, bare bones
//
//   /app/hello                 the project, with links to each list
//   /app/hello/{kind}          a list: zones, spaces, assets (shown as
//                              Equipment), or sources
//   /app/hello/{kind}/{id}     one entity, with links to the ones it names
//
// Its styles are in ext-hello.css, next to this file. Every page sits inside
// an element with class "ext-hello", and every rule in the CSS is inside
// @scope (.ext-hello), so they style hello's pages and nothing else.
//

import type { Asset, Proj, Source, Space, Zone } from "@astra-obi/shared/proj";
import { el } from "@astra-obi/client/dom";
import { type App, ExtClient, type Page } from "@astra-obi/client/ext-client";
import { fetchJson } from "@astra-obi/client/fetch-json";

/** The lists, by their path segment. */
const kinds = {
  zones:   "Zones",
  spaces:  "Spaces",
  assets:  "Equipment",
  sources: "Sources",
} as const;

type Kind = keyof typeof kinds;

type Entity = Zone | Space | Asset | Source;

export default class HelloClient extends ExtClient {
  /** The proj, loaded on first use; cleared on a failure so the next page tries again. */
  #proj: Promise<Proj> | undefined;

  /** Load the ext's stylesheet before any of its pages show. */
  async onStart(): Promise<void> {
    await loadCss(new URL("ext-hello.css", import.meta.url).href);
  }

  app(): App {
    return {
      label: "Hello",
      page: (path) => this.#page(path),
    };
  }

  /** Return the page at `path`, or undefined if there is none. */
  #page(path: string[]): Page | undefined {
    const [kind, id, ...rest] = path;

    // /app/hello
    if (kind === undefined) {
      return this.#loading("Hello", projPage);
    }

    if (!isKind(kind) || rest.length > 0) {
      return undefined;
    }

    // /app/hello/{kind}
    if (id === undefined) {
      return this.#loading(kinds[kind], (proj) => listPage(proj, kind));
    }

    // /app/hello/{kind}/{id}
    return this.#loading(id, (proj) => entityPage(proj, kind, id));
  }

  /** Return a page that shows "Loading..." until the proj loads, then what `render` makes of it. */
  #loading(title: string, render: (proj: Proj) => Node[]): Page {
    const body = el("div", { class: "ext-hello" }, "Loading...");
    this.#loadProj().then(
      (proj) => body.replaceChildren(...render(proj)),
      (err) => {
        console.error("hello: could not load the project", err);
        body.replaceChildren("Could not load the project.");
      },
    );
    return { title, body: [body] };
  }

  /** Return the proj, reading it from the server the first time. */
  #loadProj(): Promise<Proj> {
    if (this.#proj === undefined) {
      this.#proj = fetchJson<Proj>("/data/proj");
      this.#proj.catch(() => { this.#proj = undefined; });
    }
    return this.#proj;
  }
}

//////////////////////////////////////////////////////////////////////////
// Pages
//////////////////////////////////////////////////////////////////////////

/** Return the project page: its details, and a link to each list. */
function projPage(proj: Proj): Node[] {
  return [
    el("h1", {}, proj.name),
    fields([
      ["Id",        String(proj.id)],
      ["City",      proj.city],
      ["Area",      proj.area?.toLocaleString() ?? "-"],
      ["Time zone", proj.tz],
    ]),
    el("ul", {}, ...Object.entries(kinds).map(([kind, label]) =>
      el("li", {}, el("a", { href: `/app/hello/${kind}` }, label), ` (${proj[kind as Kind].length})`),
    )),
  ];
}

/** Return a list page: every entity of `kind`, each linking to its page. */
function listPage(proj: Proj, kind: Kind): Node[] {
  const list: Entity[] = proj[kind];
  return [
    breadcrumb(proj, kinds[kind]),
    el("h1", {}, kinds[kind]),
    list.length === 0
      ? el("p", {}, "None")
      : el("table", { class: "list" },
          el("thead", {}, el("tr", {}, el("th", {}, "Name"), el("th", {}, "Type"))),
          el("tbody", {}, ...list.map((e) =>
            el("tr", {}, el("td", {}, entityLink(kind, e)), el("td", {}, e.type)),
          )),
        ),
  ];
}

/** Return an entity's page: its fields, linking to the entities it names. */
function entityPage(proj: Proj, kind: Kind, id: string): Node[] {
  const e = (proj[kind] as Entity[]).find((x) => x.id === id);
  const crumbs = breadcrumb(proj, el("a", { href: `/app/hello/${kind}` }, kinds[kind]), e?.name ?? id);
  if (e === undefined) {
    return [crumbs, el("p", {}, `Not found: ${id}`)];
  }

  const ref = (k: Kind, ids: string | string[] | undefined) => refs(proj, k, ids);
  const rows: [string, Node | string][] = [
    ["Id",   e.id],
    ["Type", e.type],
  ];
  switch (kind) {
    case "zones": {
      const z = e as Zone;
      rows.push(
        ["Parent zone",  ref("zones",  z.parentZoneId)],
        ["Feeds spaces", ref("spaces", z.feedsSpaceIds)],
        ["Fed by",       ref("assets", z.fedByAssetIds)],
      );
      break;
    }
    case "spaces": {
      const s = e as Space;
      rows.push(
        ["Parent space", ref("spaces", s.parentSpaceId)],
        ["Zones",        ref("zones",  s.parentZoneIds)],
        ["Equipment",    ref("assets", s.containsAssetIds)],
        ["Fed by",       ref("assets", s.fedByAssetIds)],
      );
      break;
    }
    case "assets": {
      const a = e as Asset;
      rows.push(
        ["Space",   ref("spaces",  a.parentSpaceId)],
        ["Zones",   ref("zones",   a.parentZoneIds)],
        ["Fed by",  ref("assets",  a.fedByAssetIds)],
        ["Sources", ref("sources", a.sourceIds)],
      );
      break;
    }
    case "sources": {
      const s = e as Source;
      rows.push(
        ["Address",   s.addr],
        ["Enabled",   s.enabled ? "yes" : "no"],
        ["Equipment", ref("assets", s.parentAssetId)],
      );
      break;
    }
  }
  return [crumbs, el("h1", {}, e.name), fields(rows)];
}

//////////////////////////////////////////////////////////////////////////
// Helpers
//////////////////////////////////////////////////////////////////////////

/** Return whether `s` names a list. */
function isKind(s: string): s is Kind {
  return Object.hasOwn(kinds, s);
}

/**
 * Return the breadcrumb for a page below the project's: the project, then
 * `crumbs` in order; the last is the page itself.
 */
function breadcrumb(proj: Proj, ...crumbs: (Node | string)[]): HTMLElement {
  const items = [el("a", { href: "/app/hello" }, proj.name), ...crumbs];
  return el("nav", { class: "breadcrumb", "aria-label": "Breadcrumb" },
    el("ol", {}, ...items.map((item, i) =>
      i === items.length - 1 ? el("li", { "aria-current": "page" }, item) : el("li", {}, item),
    )),
  );
}

/** Return a table of label and value rows. */
function fields(rows: [string, Node | string][]): HTMLTableElement {
  return el("table", { class: "fields" }, el("tbody", {}, ...rows.map(([label, value]) =>
    el("tr", {}, el("th", {}, label), el("td", {}, value)),
  )));
}

/**
 * Add a stylesheet to the page, and return once it has loaded, or failed:
 * the pages still work without it.
 */
function loadCss(href: string): Promise<void> {
  return new Promise((resolve) => {
    const link = el("link", { rel: "stylesheet", href });
    link.addEventListener("load", () => resolve());
    link.addEventListener("error", () => {
      console.error(`hello: could not load ${href}`);
      resolve();
    });
    document.head.append(link);
  });
}

/** Return a link to an entity's page, named by its name. */
function entityLink(kind: Kind, e: Entity): HTMLAnchorElement {
  return el("a", { href: `/app/hello/${kind}/${encodeURIComponent(e.id)}` }, e.name);
}

/** Return links to the entities of `kind` with these ids, comma-separated; "-" for none. */
function refs(proj: Proj, kind: Kind, ids: string | string[] | undefined): Node | string {
  const list = ids === undefined ? [] : typeof ids === "string" ? [ids] : ids;
  if (list.length === 0) {
    return "-";
  }
  const span = el("span");
  list.forEach((id, i) => {
    const e = (proj[kind] as Entity[]).find((x) => x.id === id);
    span.append(i > 0 ? ", " : "", e === undefined ? id : entityLink(kind, e));
  });
  return span;
}
