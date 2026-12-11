// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Hello ext, client side: an app that browses the project, bare bones
//
//   (app home)               the project, with a link to each list, and
//                            to the error page samples
//   {kind}                   a list: zones, spaces, assets, or sources
//   {kind}/{id}              one entity, with links to the ones it names,
//                            and its props (spaces and assets); a source's
//                            points, with their values, live
//   samples                  the error page samples, a link to each
//   samples/not-found        no such page: Astra's Not found page
//   samples/server-error     a fetch the server fails: Astra's Error page
//   samples/client-error     a page that throws: Astra's Error page
//
// Each is under the app's URL, /proj/{proj}/app/hello; ExtClient.appUrl
// builds the links.
//
// Its styles are in ext-hello.css, next to this file, named in ext.json's
// client_css. Astra shows each page inside <div class="ext-hello">, and every
// rule in the CSS is inside @scope (.ext-hello), so they style hello's pages
// and nothing else.
//

import type { Asset, Entity, EntityList, Point, PointVal, Props, Source, Space, Zone } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { PropDef, TypeDef, TypeDefs } from "@astra-obi/shared/type-defs";
import { el } from "@astra-obi/client/dom";
import { type App, ExtClient, type Page } from "@astra-obi/client/ext-client";
import { fetchJson } from "@astra-obi/client/fetch-json";
import { projDataUrl } from "@astra-obi/client/urls";

/** The lists' labels, by the Proj field each lists, which is also its path segment. */
const kinds: Record<EntityList, string> = {
  zones:   "Zones",
  spaces:  "Spaces",
  assets:  "Assets",
  sources: "Sources",
};

/** What hello's pages show: the project, and the type defs to read it by. */
interface Data {
  proj: Proj;
  typeDefs: TypeDefs;
}

/** Return the URL of hello's page at `path`. */
type Url = (...path: string[]) => string;

/** How often a source's page reads its points' values again, in ms. */
const LIVE_INTERVAL = 10_000;

export default class HelloClient extends ExtClient {
  /** The data, loaded on first use; cleared on a failure so the next page tries again. */
  #data: Promise<Data> | undefined;

  app(): App {
    return {
      label: "Hello",
      page: (path) => this.#page(path),
    };
  }

  /**
   * Return the page at `path`, once the data has loaded; or undefined if
   * there is none. Astra shows "Loading..." meanwhile, and its Error page if
   * this rejects.
   */
  async #page(path: string[]): Promise<Page | undefined> {
    const [first, id, ...rest] = path;
    const url: Url = (...p) => this.appUrl(...p);

    // samples/{name}
    if (first === "samples" && id !== undefined && rest.length === 0) {
      return this.#sample(id);
    }

    if (rest.length > 0 || (first !== undefined && first !== "samples" && !isKind(first))) {
      return undefined;
    }
    const data = await this.#load();

    // app home
    if (first === undefined) {
      return { title: "Hello", body: projPage(url, data.proj) };
    }

    // samples
    if (first === "samples") {
      return { title: "Error pages", body: samplesPage(url, data.proj) };
    }

    // {kind}
    if (id === undefined) {
      return { title: kinds[first], body: listPage(url, data, first) };
    }

    // {kind}/{id}
    const e = (data.proj[first] as Entity[]).find((x) => x.id === id);
    if (e === undefined) {
      return undefined;
    }
    const body = entityPage(url, data, first, e);
    if (first === "sources") {
      body.push(...await pointsSection(e.id));
    }
    return { title: e.name, body };
  }

  /** Return sample page `name`, which shows one of Astra's error pages; undefined if there is no such sample. */
  async #sample(name: string): Promise<Page | undefined> {
    switch (name) {
      // no such page: return undefined
      case "not-found":
        return undefined;

      // the server fails: its 500 rejects fetchJson with an HttpError
      case "server-error":
        await fetchJson(this.dataUrl("/fail"));
        return undefined;

      // the page fails in the browser
      case "client-error":
        throw new Error("hello: a sample client error");

      default:
        return undefined;
    }
  }

  /** Return the data, reading it from the server the first time. */
  #load(): Promise<Data> {
    if (this.#data === undefined) {
      this.#data = Promise.all([fetchJson<Proj>(projDataUrl()), fetchJson<TypeDefs>("/data/type-defs")])
        .then(([proj, typeDefs]) => ({ proj, typeDefs }));
      this.#data.catch(() => { this.#data = undefined; });
    }
    return this.#data;
  }
}

//////////////////////////////////////////////////////////////////////////
// Pages
//////////////////////////////////////////////////////////////////////////

/** Return the project page: its details, a link to each list with its count, and to the samples. */
function projPage(url: Url, proj: Proj): Node[] {
  return [
    el("h1", {}, proj.name),
    fields([
      ["Id",        el("span", { class: "id" }, String(proj.id))],
      ["City",      proj.city],
      ["Area",      proj.area?.toLocaleString() ?? "-"],
      ["Time zone", proj.tz],
      ...Object.entries(kinds).map(([kind, label]): [string, Node] => [
        label,
        el("a", { href: url(kind) }, `${proj[kind as EntityList].length} ${label.toLowerCase()}`),
      ]),
      ["Error pages", el("a", { href: url("samples") }, `${errorSamples(url).length} samples`)],
    ]),
  ];
}

/** Return the samples page: a link to each error page sample. */
function samplesPage(url: Url, proj: Proj): Node[] {
  return [
    breadcrumb(url, proj, "Error pages"),
    el("h1", {}, "Error pages"),
    el("p", { class: "none" }, "How a page that is not found, or fails, is shown."),
    fields(errorSamples(url).map(([label, href, what]): [string, Node] => [label, el("a", { href }, what)])),
  ];
}

/** Return the error page samples: each one's label, URL, and what it does. */
function errorSamples(url: Url): [string, string, string][] {
  return [
    ["Not found",              url("samples", "not-found"),    "a page that is not there"],
    ["Not found, from server", "/hello-sample-not-found",       "a full page load of a URL with no route"],
    ["Server error",           url("samples", "server-error"), "a fetch the server fails with a 500"],
    ["Client error",           url("samples", "client-error"), "a page that throws in the browser"],
  ];
}

/** Return a list page: every entity of `kind`, each linking to its page. */
function listPage(url: Url, { proj, typeDefs }: Data, kind: EntityList): Node[] {
  const list: Entity[] = proj[kind];
  return [
    breadcrumb(url, proj, kinds[kind]),
    el("h1", {}, kinds[kind]),
    list.length === 0
      ? el("p", {}, "None")
      : el("table", { class: "list" },
          el("thead", {}, el("tr", {}, el("th", {}, "Name"), el("th", {}, "Type"), el("th", {}, "Id"))),
          el("tbody", {}, ...list.map((e) =>
            el("tr", {},
              el("td", {}, entityLink(url, kind, e)),
              el("td", {}, typeName(typeDefs, kind, e.type)),
              el("td", {}, el("span", { class: "id" }, e.id)),
            ),
          )),
        ),
  ];
}

/** Return entity `e`'s page: its fields, linking to the entities it names; and its props, if it has any. */
function entityPage(url: Url, { proj, typeDefs }: Data, kind: EntityList, e: Entity): Node[] {
  const crumbs = breadcrumb(url, proj, el("a", { href: url(kind) }, kinds[kind]), e.name);

  const ref = (k: EntityList, ids: string | string[] | undefined) => refs(url, proj, k, ids);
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

//////////////////////////////////////////////////////////////////////////
// Live points
//////////////////////////////////////////////////////////////////////////

/**
 * Return a source's Points section: a table of its points, with their
 * values, read again every LIVE_INTERVAL while the table is on the page.
 */
async function pointsSection(sourceId: string): Promise<Node[]> {
  const query = `?source_id=${encodeURIComponent(sourceId)}`;
  const readValues = () => fetchJson<PointVal[]>(projDataUrl("values") + query);
  const [points, values] = await Promise.all([fetchJson<Point[]>(projDataUrl("points") + query), readValues()]);
  if (points.length === 0) {
    return [el("h2", {}, "Points"), el("p", { class: "none" }, "None")];
  }

  // a value cell per point, by id, for the updates to fill in
  const cells = new Map(points.map((p) => [p.id, el("td", { class: "val" })]));
  const status = el("p", { class: "live" });
  const show = (vals: PointVal[]) => {
    for (const v of vals) {
      const p = points.find((x) => x.id === v.id);
      const cell = cells.get(v.id);
      if (p === undefined || cell === undefined) {
        continue;
      }
      const text = pointValue(p, v);
      if (cell.textContent !== text) {
        cell.textContent = text;
        cell.classList.toggle("fault", v.status === "fault");
        flash(cell);
      }
    }
    status.replaceChildren(el("span", { class: "dot" }), `Live, updated ${new Date().toLocaleTimeString()}`);
    status.classList.remove("stale");
  };
  show(values);

  const table = el("table", { class: "list" },
    el("thead", {}, el("tr", {},
      el("th", {}, "Name"), el("th", {}, "Value"), el("th", {}, "Type"), el("th", {}, "Id"),
    )),
    el("tbody", {}, ...points.map((p) =>
      el("tr", {},
        el("td", {}, p.name, p.desc ? el("div", { class: "desc" }, p.desc) : undefined),
        cells.get(p.id) ?? el("td"),
        el("td", {}, el("span", { class: "type" }, p.type)),
        el("td", {}, el("span", { class: "id" }, p.id)),
      ),
    )),
  );

  // read again until the page is left: once the table is off the page, stop
  const timer = setInterval(() => {
    if (!table.isConnected) {
      clearInterval(timer);
      return;
    }
    readValues().then(
      (vals) => table.isConnected && show(vals),
      (err) => {
        console.error("hello: could not read values", err);
        status.replaceChildren(el("span", { class: "dot" }), "Not updating: could not read values; trying again");
        status.classList.add("stale");
      },
    );
  }, LIVE_INTERVAL);

  return [el("h2", {}, "Points"), status, table];
}

/**
 * Return a point's value for display: a number with its unit, a state's
 * name, "on" or "off"; "fault" with its error code; "-" if none.
 */
function pointValue(p: Point, v: PointVal): string {
  if (v.status === "fault") {
    return v.errCode ? `fault: ${v.errCode}` : "fault";
  }
  if (v.val === null || v.val === "na") {
    return "-";
  }
  const state = p.enumStates?.find((s) => s.val === v.val);
  if (state !== undefined) {
    return state.name;
  }
  switch (p.kind) {
    case "bool":
      return v.val === 0 ? "off" : "on";
    case "enum":
      return String(v.val);
    default: {
      const n = v.val.toLocaleString(undefined, { maximumFractionDigits: 2 });
      return p.unit === undefined || p.unit === "" ? n : `${n} ${p.unit}`;
    }
  }
}

/** Flash `cell`'s background, to show its value just changed. */
function flash(cell: HTMLElement): void {
  cell.classList.remove("changed");
  void cell.offsetWidth;   // restart the animation
  cell.classList.add("changed");
}

//////////////////////////////////////////////////////////////////////////
// Helpers
//////////////////////////////////////////////////////////////////////////

/** Return whether `s` names a list. */
function isKind(s: string): s is EntityList {
  return Object.hasOwn(kinds, s);
}

/**
 * Return the breadcrumb for a page below the project's: the project, then
 * `crumbs` in order; the last is the page itself.
 */
function breadcrumb(url: Url, proj: Proj, ...crumbs: (Node | string)[]): HTMLElement {
  const items = [el("a", { href: url() }, proj.name), ...crumbs];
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
 * Return an entity's type: its name, from the type defs, and its id as a
 * badge: "Variable Air Volume Unit  mech.vav". Sources have no type defs, so
 * just the badge.
 */
function typeName(typeDefs: TypeDefs, kind: EntityList, type: string): Node {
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

/** Return a link to an entity's page, named by its name. */
function entityLink(url: Url, kind: EntityList, e: Entity): HTMLAnchorElement {
  return el("a", { href: url(kind, e.id) }, e.name);
}

/** Return links to the entities of `kind` with these ids, comma-separated; "-" for none. */
function refs(url: Url, proj: Proj, kind: EntityList, ids: string | string[] | undefined): Node | string {
  const list = ids === undefined ? [] : typeof ids === "string" ? [ids] : ids;
  if (list.length === 0) {
    return "-";
  }
  const span = el("span");
  list.forEach((id, i) => {
    const e = (proj[kind] as Entity[]).find((x) => x.id === id);
    span.append(i > 0 ? ", " : "", e === undefined ? id : entityLink(url, kind, e));
  });
  return span;
}
