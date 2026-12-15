// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// EntityPage: one entity, {kind}/{id}: its fields, linking to
// the entities it names; its props, for spaces and assets; and a
// source's points, with their values, live
//

import type { Asset, Entity, EntityList, Props, Source, Space, Zone } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { PropDef } from "@astra-obi/shared/type-defs";
import { AppPage } from "@astra-obi/client/app-page";
import { type Child, el } from "@astra-obi/client/dom";
import type HelloClient from "../hello-client.ts";
import type { Data } from "../hello-client.ts";
import { LivePoints } from "../live-points.ts";
import { breadcrumb, fields, isKind, kinds, refs, typeName } from "../ui.ts";

/** How often a source's page reads its points' values again, in ms. */
const LIVE_INTERVAL = 10_000;

export default class EntityPage extends AppPage<HelloClient> {
  /** The entity's kind, from the path. */
  #kind!: EntityList;

  /** The entity. */
  #entity!: Entity;

  /** The data. */
  #data!: Data;

  /** A source's points, with values; undefined for other kinds. */
  #points: LivePoints | undefined;

  override async load(): Promise<void> {
    const { kind, id } = this.args;
    if (!isKind(kind)) {
      this.notFound();
    }
    this.#kind = kind;
    this.#data = await this.client.data();
    this.#entity = (this.#data.proj[kind] as Entity[]).find((x) => x.id === id) ?? this.notFound();
    if (kind === "sources") {
      this.#points = await LivePoints.load(id);
    }
  }

  title(): string {
    return this.#entity.name;
  }

  render(): Child[] {
    const body = entityBody(this.client, this.#data, this.#kind, this.#entity);
    if (this.#points !== undefined) {
      body.push(...this.#points.render());
    }
    return body;
  }

  override onShow(): void {
    const points = this.#points;
    if (points !== undefined) {
      this.every(LIVE_INTERVAL, () => points.update());
    }
  }
}

/**
 * Return entity `e`'s content: its fields, linking to the
 * entities it names; and its props, if it has any.
 */
function entityBody(client: HelloClient, { proj, typeDefs }: Data, kind: EntityList, e: Entity): Node[] {
  const crumbs = breadcrumb(client, proj, el("a", { href: client.appUrl(kind) }, kinds[kind]), e.name);

  const ref = (k: EntityList, ids: string | string[] | undefined) => refs(client, proj, k, ids);
  const rows: [string, Node | string][] = [
    ["Id",   el("span", { class: "id" }, e.id)],
    ["Type", typeName(typeDefs, kind, e.type)],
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
  const page: Node[] = [crumbs, el("h1", {}, e.name), fields(rows)];
  if (kind === "spaces" || kind === "assets") {
    const defs = kind === "spaces" ? typeDefs.spaceProps : typeDefs.assetProps;
    page.push(el("h2", {}, "Properties"), propsTable(proj, defs, (e as Space | Asset).props));
  }
  return page;
}

/**
 * Return a table of the props set, in the order their PropDefs are in, each
 * shown as its type says; then any without a PropDef, by id, as they are.
 */
function propsTable(proj: Proj, defs: PropDef[], props: Props): Node {
  const known = defs.filter((d) => Object.hasOwn(props, d.id));
  const unknown = Object.keys(props).filter((k) => !defs.some((d) => d.id === k));
  if (known.length + unknown.length === 0) {
    return el("p", { class: "none" }, "None set");
  }
  return fields([
    ...known.map((d): [string, string] => [d.name, propValue(proj, d.type, props[d.id])]),
    ...unknown.map((k): [string, string] => [k, String(props[k])]),
  ]);
}

/** Return a prop's value for display, as its PropDef's type says to read it (see Props). */
function propValue(proj: Proj, type: string, value: string | number | boolean): string {
  switch (type) {
    case "date": {
      const [y, m, d] = String(value).split("-").map(Number);
      const date = new Date(y, m - 1, d);
      return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(undefined, { dateStyle: "medium" });
    }
    case "currency": {
      const fmt = new Intl.NumberFormat(undefined, { style: "currency", currency: proj.currency });
      const digits = fmt.resolvedOptions().maximumFractionDigits ?? 2;
      return fmt.format(Number(value) / 10 ** digits);
    }
    case "duration":
      return duration(String(value));
    default:
      return String(value);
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

