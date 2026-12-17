// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Entity, EntityList, Props, Source, Space, Zone } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { PropDef } from "@astra-obi/shared/type-defs";
import type { AppContext } from "@astra-obi/client/app-context";
import { Page } from "@astra-obi/client/page";
import { html, type HtmlValue } from "@astra-obi/client/dom";
import { livePoints } from "../live-points.ts";
import { breadcrumb, fields, findEntity, isKind, kinds, refs, typeName } from "../ui.ts";

//////////////////////////////////////////////////////////////////////////
// EntityPage
//////////////////////////////////////////////////////////////////////////

/**
 * One entity, {kind}/{id}: its fields, linking to the entities
 * it names; its props, for spaces and assets; and a source's
 * points, with their values, live: livePoints().
 */
export default class EntityPage extends Page {

  /** The entity's kind, from the path. */
  #kind!: EntityList;

  /** The entity. */
  #entity!: Entity;

  override async load(): Promise<void> {
    const { kind, id } = this.args;
    if (!isKind(kind)) {
      this.notFound();
    }
    this.#kind = kind;
    this.#entity = findEntity(this.cx.proj(), kind, id) ?? this.notFound();
    this.setTitle(this.#entity.name);
  }

  render(): HTMLElement {
    const cx = this.cx;
    const proj = cx.proj();
    const typeDefs = cx.typeDefs();
    const kind = this.#kind;
    const e = this.#entity;

    const defs = kind === "spaces" ? typeDefs.spaceProps : kind === "assets" ? typeDefs.assetProps : undefined;
    const props = defs && propsTable(proj, defs, (e as Space | Asset).props);
    const points = kind === "sources" && livePoints(cx, e.id, proj.points(e.id));

    return html`
      <div>
        ${breadcrumb(cx, proj, html`<a href="${cx.pageUrl(kind)}">${kinds[kind]}</a>`, e.name)}
        <h1>${e.name}</h1>
        ${fields(entityFields(cx, kind, e))}
        ${props && [html`<h2>Properties</h2>`, props]}
        ${points && [html`<h2>Points</h2>`, points]}
      </div>`;
  }
}

/**
 * Return entity `e`'s fields, linking to the entities it names.
 */
function entityFields(cx: AppContext, kind: EntityList, e: Entity): [string, HtmlValue][] {
  const proj = cx.proj();
  const ref = (k: EntityList, ids: string | string[] | undefined) => refs(cx, proj, k, ids);
  const rows: [string, HtmlValue][] = [
    ["Id",   html`<span class="id">${e.id}</span>`],
    ["Type", typeName(cx.typeDefs(), kind, e.type)],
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
        ["Assets",       ref("assets", s.containsAssetIds)],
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
        ["Asset",     ref("assets", s.parentAssetId)],
      );
      break;
    }
  }
  return rows;
}

/**
 * Return a table of the props set, in the order their PropDefs are in, each
 * shown as its type says; then any without a PropDef, by id, as they are.
 */
function propsTable(proj: Proj, defs: PropDef[], props: Props): HTMLElement {
  const known = defs.filter((d) => Object.hasOwn(props, d.id));
  const unknown = Object.keys(props).filter((k) => !defs.some((d) => d.id === k));
  if (known.length + unknown.length === 0) {
    return html`<p class="none">None set</p>`;
  }
  return fields([
    ...known.map((d): [string, string] => [d.name, propValue(proj, d.type, props[d.id])]),
    ...unknown.map((k): [string, string] => [k, props[k]]),
  ]);
}

/** Return a prop's value for display, as its PropDef's type says to read it (see Props). */
function propValue(proj: Proj, type: string, value: string): string {
  switch (type) {
    case "date": {
      const [y, m, d] = value.split("-").map(Number);
      const date = new Date(y, m - 1, d);
      return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { dateStyle: "medium" });
    }
    case "currency": {
      const fmt = new Intl.NumberFormat(undefined, { style: "currency", currency: proj.meta.currency });
      const digits = fmt.resolvedOptions().maximumFractionDigits ?? 2;
      return fmt.format(Number(value) / 10 ** digits);
    }
    case "duration":
      return duration(value);
    default:
      return value;
  }
}

/** Return an ISO 8601 duration in words: "P15Y" is "15 years", "P1Y6M" is "1 year, 6 months"; else as it is. */
function duration(iso: string): string {
  const m = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$/.exec(iso);
  if (m === null || iso === "P") {
    return iso;
  }
  const parts = ["year", "month", "week", "day"].flatMap((unit, i) => {
    const n = Number(m[i + 1] ?? 0);
    return n === 0 ? [] : [`${n} ${unit}${n === 1 ? "" : "s"}`];
  });
  return parts.length === 0 ? iso : parts.join(", ");
}
