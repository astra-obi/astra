// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Entity, EntityList } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { TypeDef, TypeDefs } from "@astra-obi/shared/type-defs";
import { el } from "@astra-obi/client/dom";
import type { AppContext } from "@astra-obi/client/app-context";

//////////////////////////////////////////////////////////////////////////
// UI Helpers
//////////////////////////////////////////////////////////////////////////

/** The lists' labels, by the Proj method each lists, which is also its path segment. */
export const kinds: Record<EntityList, string> = {
  zones:   "Zones",
  spaces:  "Spaces",
  assets:  "Assets",
  sources: "Sources",
};

/** Return whether `s` names a list. */
export function isKind(s: string): s is EntityList {
  return Object.hasOwn(kinds, s);
}

/**
 * Return the breadcrumb for a page below the project's: the project, then
 * `crumbs` in order; the last is the page itself.
 */
export function breadcrumb(cx: AppContext, proj: Proj, ...crumbs: (Node | string)[]): HTMLElement {
  const items = [el("a", { href: cx.pageUrl() }, proj.meta.name), ...crumbs];
  return el("nav", { class: "breadcrumb", "aria-label": "Breadcrumb" },
    el("ol", {}, ...items.map((item, i) =>
      i === items.length - 1 ? el("li", { "aria-current": "page" }, item) : el("li", {}, item),
    )),
  );
}

/** Return a table of label and value rows. */
export function fields(rows: [string, Node | string][]): HTMLTableElement {
  return el("table", { class: "fields" }, el("tbody", {}, ...rows.map(([label, value]) =>
    el("tr", {}, el("th", {}, label), el("td", {}, value)),
  )));
}

/**
 * Return an entity's type: its name, from the type defs, and its id as a
 * badge: "Variable Air Volume Unit  mech.vav". Sources have no type defs, so
 * just the badge.
 */
export function typeName(typeDefs: TypeDefs, kind: EntityList, type: string): Node {
  const types: Record<EntityList, TypeDef[]> = {
    zones:   typeDefs.zoneTypes,
    spaces:  typeDefs.spaceTypes,
    assets:  typeDefs.assetTypes,
    sources: [],
  };
  const def = types[kind].find((t) => t.id === type);
  const badge = el("span", { class: "type" }, type);
  return def === undefined ? badge : el("span", {}, def.name, " ", badge);
}

/**
 * Return the entity of `kind` with id `id`, or undefined if
 * there is none.
 */
export function findEntity(proj: Proj, kind: EntityList, id: string): Entity | undefined {
  switch (kind) {
    case "zones":   return proj.zone(id);
    case "spaces":  return proj.space(id);
    case "assets":  return proj.asset(id);
    case "sources": return proj.source(id);
  }
}

/** Return the number of entities of `kind`. */
export function entitySize(proj: Proj, kind: EntityList): number {
  switch (kind) {
    case "zones":   return proj.zoneSize();
    case "spaces":  return proj.spaceSize();
    case "assets":  return proj.assetSize();
    case "sources": return proj.sourceSize();
  }
}

/** Return a link to an entity's page, named by its name. */
export function entityLink(cx: AppContext, kind: EntityList, e: Entity): HTMLAnchorElement {
  return el("a", { href: cx.pageUrl(kind, e.id) }, e.name);
}

/** Return links to the entities of `kind` with these ids, comma-separated; "-" for none. */
export function refs(cx: AppContext, proj: Proj, kind: EntityList, ids: string | string[] | undefined): Node | string {
  const list = ids === undefined ? [] : typeof ids === "string" ? [ids] : ids;
  if (list.length === 0) {
    return "-";
  }
  const span = el("span");
  list.forEach((id, i) => {
    const e = findEntity(proj, kind, id);
    span.append(i > 0 ? ", " : "", e === undefined ? id : entityLink(cx, kind, e));
  });
  return span;
}
