---
title: Client side
description: Show an app's pages, with routes, a sidebar, and styles.
---

An app's client side is a class that extends `App`, default-exported from
the module `app.json` names in `app`. Its routes say which page to show for
each URL:

```ts title="src/client/refine-app.ts"
import { App } from "@astra-obi/client/app";
import type { AppRoute } from "@astra-obi/client/app-route";
import HomePage from "./pages/home-page.ts";
import TypePage from "./pages/type-page.ts";

export default class RefineApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/",       page: HomePage },
      { path: "/{type}", page: TypePage },
    ];
  }
}
```

Astra's own modules are imported by name, from `@astra-obi/client` and
`@astra-obi/shared`, as listed in {@link guides/apps/client#modules}; the
app's own by relative path. The browser loads them as they are, so each
import names its file, `.ts` and all.

## Routes

A route's `path` is relative to the app's pages in the current project, so
`/{type}` in project 101 is `/proj/101/app/refine/{type}`. In a path:

- A plain segment, like `/settings`, matches only itself.
- A `{name}` segment matches any one segment, and the page reads what it
  matched as `this.args.name`.
- A last segment of `*` matches the rest of the URL, one segment or more, as
  `this.args["*"]`.

Astra tries the routes in order and shows the first that matches, so put a
plain segment before a `{name}` it would also match. A URL that matches no
route shows Astra's Not found page.

Routes ignore a URL's query, the part after `?`, so a page that uses one
reads it from `location.search`. A link that changes only the query makes a
new page, as any link does.

## Pages

A page is a class that extends `Page`. Astra makes a new one for each
visit, then calls its `load()`, if it has one, and its `render()`. Refine's
home page shows its bins, which a plain function sorts, so a test can check
it with no browser (see {@link guides/apps/anatomy#develop}):

```ts title="src/client/bins.ts"
import type { Asset } from "@astra-obi/shared/model";

/** Return how many of `assets` there are of each type, by type. */
export function binsOf(assets: Iterable<Asset>): Map<string, number> {
  const bins = new Map<string, number>();
  for (const asset of assets) {
    bins.set(asset.type, (bins.get(asset.type) ?? 0) + 1);
  }
  return bins;
}
```

```ts title="src/client/pages/home-page.ts"
import { html } from "@astra-obi/client/dom";
import { Page } from "@astra-obi/client/page";
import { binsOf } from "../bins.ts";

/** The project's equipment, sorted into bins by type. */
export default class HomePage extends Page {
  override render(): HTMLElement {
    const bins = binsOf(this.cx.proj().assets());
    const rows = [...bins].map(([type, n]) => html`
      <li><a href="${this.cx.pageUrl(type)}">${type}</a>: ${n}</li>`);
    return html`
      <div>
        <h1>Bins</h1>
        <ul>${rows}</ul>
      </div>`;
  }
}
```

`render()` returns one element, which holds the rest. `html` builds it from
markup, and treats every `${}` value as text or nodes, never as markup, so
names from the project need no escaping. In the markup:

- A string or number shows as text, and an element as itself.
- A list shows each of its items, so `.map()` can build rows.
- `null`, `undefined`, or `false` shows nothing, so `${done && "Done"}`
  shows "Done" only when `done` is true.
- In an attribute, `null`, `undefined`, or `false` leaves the attribute
  out, so `disabled="${!ready}"` disables only when `ready` is false.

`load()` reads anything the page needs before it renders. Astra shows a
spinner while a slow one runs, and its Error page if it throws. A page whose
`{name}` matches nothing calls `notFound()`, which throws, so nothing after
it runs, and Astra shows the Not found page:

```ts title="src/client/pages/type-page.ts"
import type { Asset } from "@astra-obi/shared/model";
import { html } from "@astra-obi/client/dom";
import { Page } from "@astra-obi/client/page";

/** One bin: the equipment of one type, by name. */
export default class TypePage extends Page {
  #assets: Asset[] = [];

  override async load(): Promise<void> {
    this.#assets = [...this.cx.proj().assets()].filter((a) => a.type === this.args.type);
    if (this.#assets.length === 0) {
      this.notFound();
    }
    this.setTitle(this.args.type);
  }

  override render(): HTMLElement {
    return html`
      <div>
        <h1>${this.args.type}</h1>
        <ul>${this.#assets.map((a) => html`<li>${a.name}</li>`)}</ul>
      </div>`;
  }
}
```

`setTitle()` sets the browser tab's title; it is the app's name until a
page sets it.

## The context

Each page has a context, `this.cx`, for the project it is in:

| Member                         | What                                                |
| ------------------------------ | --------------------------------------------------- |
| `proj()`                       | The project: its zones, spaces, equipment, sources  |
| `typeDefs()`                   | The types of spaces, zones, and equipment, by name  |
| `pageUrl(...path)`             | The URL of one of this app's pages                  |
| `serverUrl(path)`              | The URL of one of this app's server routes          |
| `fetchJson(path, init?)`       | Call one of this app's server routes                |
| `watchVals(source, fn, opts?)` | Call `fn` with a source's live values, on each read |
| `trends(points, opts?)`        | Trends of points, for a chart                       |
| `findings(start, end?)`        | The project's findings, month by month              |
| `user`, `app`, `apps`          | Who is signed in, this app, and the apps they see   |

The project and types are read before the page loads, so any method can
call `proj()` and `typeDefs()` without waiting. {@link guides/apps/projects}
shows what is in them.

Watch each source a page needs: Astra reads them all together, in one
request, every few seconds. Give `opts.pointTypes` to read only the points
the page shows, not every point of each source. {@link guides/apps/live}
shows live values and charts in a page.

When the page leaves the screen, its context ends: live values stop, and a
fetch still running is cancelled, so a page has nothing to clean up.

## Sidebar

An app shows a sidebar, between the apps bar and its pages, by overriding
`sidebar()`:

```ts
override sidebar(cx: AppContext): HTMLElement | null {
  return html`<nav>...</nav>`;
}
```

Astra asks for it when the app becomes current, and keeps it while the
app's pages change. Return `null`, the default, for no sidebar.

Most sidebars are a tree. `Tree` draws one, with the keys and selection a
tree should have; how its items are organized is up to the app. Give an
item an `href` to make it a link to a page:

```ts title="src/client/refine-app.ts"
import type { AppContext } from "@astra-obi/client/app-context";
import { Tree } from "@astra-obi/client/tree";

override sidebar(cx: AppContext): HTMLElement | null {
  const tree = new Tree([
    { id: "sp.2", label: "Floor 1", href: cx.pageUrl("sp.2"), children: [
      { id: "sp.5", label: "Room 101", href: cx.pageUrl("sp.5"),
        children: [] },
    ] },
  ], { label: "Spaces" });
  return tree.elem;
}
```

Following a link does not select its item, since the sidebar outlives the
page: the app selects the item for the URL shown, and selects again each
time the URL changes, by a link, Back, or Forward. `tree.select(id)`
selects an item, expanding the items above it so it shows, or selects
nothing if `id` is `undefined`. The browser's `navigation` says when the
URL changes; stop listening once the sidebar has left the screen:

```ts
const byUrl = new Map([
  [cx.pageUrl("sp.2"), "sp.2"],
  [cx.pageUrl("sp.5"), "sp.5"],
]);
const sync = () => {
  if (tree.elem.isConnected) {
    tree.select(byUrl.get(location.pathname));
  } else {
    navigation.removeEventListener("currententrychange", sync);
  }
};
tree.select(byUrl.get(location.pathname));
navigation.addEventListener("currententrychange", sync);
return tree.elem;
```

Equipment's sidebar is a `Tree` of its equipment, by system, built this
way. Your app can have the same one, with `equipTree()` for its items:

```ts
import { equipTree } from "@astra-obi/shared/equip-tree";

const items = equipTree(cx.proj(), (id) => cx.pageUrl(id));
const tree = new Tree(items, { label: "Equipment" });
```

It gives each item the link you return for the id of its asset, system, or
group; leave that out for items with no links, as Trends does.

A tree's options can also start some items expanded, and say when one is
expanded or collapsed, so it can keep them for next time. An item can have
an `icon`, a `note` at the end of its row, or a checkbox, if it is
`checkable`, or it can be a `group` that holds others and shows how many.

## Icons

`icon()` returns one of Astra's icons, by name: any of
[Tabler's](https://tabler.io/icons) outline icons, and a few of Astra's own
in the same style. It is 16 pixels square, in the color of the text around
it; set its `width`, `height`, and `color` in CSS to change them:

```ts
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";

const button = html`<button type="button">${icon("refresh")} Refresh</button>`;
```

## Popups

A popup is an element with the browser's own `popover` attribute, which a
button opens by its id. `placeUnder()` puts it under its button each time it
opens, and keeps it inside the window:

```ts
import { html, placeUnder } from "@astra-obi/client/dom";

const button = html`<button type="button" popovertarget="bin-info">Details</button>`;
const popup = html`<div id="bin-info" popover>12 pieces of equipment</div>`;
placeUnder(popup, button, "left");
```

Put both in the page. The last argument says which edges line up, `left` or
`right`.

## Styles

Stylesheets listed in `app_css` load with the app. Each of its pages and
its sidebar is inside an element with the class `app-{id}`, so put the
app's rules in `@scope` to keep them from reaching anything else:

```css title="src/client/refine.css"
@scope (.app-refine) {
  h1 {
    font-size: var(--astra-text-xl);
  }

  a {
    color: var(--astra-color-accent);
  }
}
```

Use Astra's `--astra-` variables for colors, sizes, and spacing, so the app
matches the rest of Astra, in light and dark mode alike. Each color holds
its light and dark values, so a rule needs no `prefers-color-scheme`:

| Variable                                | What                                      |
| --------------------------------------- | ----------------------------------------- |
| `--astra-color-fg`, `-fg-muted`         | Text, and quieter text                    |
| `--astra-color-bg`, `-surface`          | The page, and a card, menu or field on it |
| `--astra-color-border`                  | Borders and dividers                      |
| `--astra-color-hover`, `-selected`      | A row under the pointer, and one selected |
| `--astra-color-accent`                  | Links and highlights                      |
| `--astra-color-primary`, `-primary-fg`  | A main button, and its text               |
| `--astra-color-warn`, `-fault`          | A warning, and a fault or error           |
| `--astra-chart-1` to `-8`               | Series colors, in the order charts use    |
| `--astra-space-1` to `-8`               | Spacing: 2, 4, 8, 12, 16, 24, 32, 48px    |
| `--astra-text-2xs` to `-2xl`            | Text sizes: 11, 12, 13, 14, 16, 20, 24px  |
| `--astra-radius-sm`, `-md`              | Corners: rows, and controls and cards     |
| `--astra-row-height`, `-control-height` | A row of a list, and a button or field    |
| `--astra-font`, `--astra-font-mono`     | Text, and code or fixed-width numbers     |

Take every padding, margin, and gap from the spacing steps, rather than a
size of the app's own.

## Modules

These are the modules a client side can import:

| Module                          | Has                                                                    |
| ------------------------------- | ---------------------------------------------------------------------- |
| `@astra-obi/client/app`         | {@link App}                                                            |
| `@astra-obi/client/app-route`   | {@link AppRoute}                                                       |
| `@astra-obi/client/app-context` | {@link AppContext}, `this.cx`; {@link WatchOpts}, {@link TrendOpts}    |
| `@astra-obi/client/app-info`    | {@link AppInfo}, as in `cx.app` and `cx.apps`                          |
| `@astra-obi/client/user-info`   | {@link UserInfo}, as in `cx.user`                                      |
| `@astra-obi/client/page`        | {@link Page}                                                           |
| `@astra-obi/client/dom`         | {@link html}, {@link placeUnder}                                       |
| `@astra-obi/client/tree`        | {@link Tree}, {@link TreeItem}, {@link TreeOpts}                       |
| `@astra-obi/client/icon`        | {@link icon}                                                           |
| `@astra-obi/client/format-prop` | {@link formatProp}, a prop's value as text to show                     |
| `@astra-obi/client/chart`       | {@link Chart}, {@link ChartOpts}, {@link SeriesOpts}                   |
| `@astra-obi/client/schematic`   | {@link schematic}, {@link systemSchematic}                             |
| `@astra-obi/client/series`      | {@link Series}, {@link SeriesSource}, {@link TimeRange}                |
| `@astra-obi/client/fetch-json`  | {@link HttpError}, as `cx.fetchJson()` throws                          |
| `@astra-obi/shared/proj`        | {@link Proj}, the project                                              |
| `@astra-obi/shared/model`       | {@link Space}, {@link Zone}, {@link Asset}, {@link Point}, ...         |
| `@astra-obi/shared/type-defs`   | {@link TypeDefs}, as `cx.typeDefs()` returns                           |
| `@astra-obi/shared/systems`     | {@link systemParts}, what a system is made of, and what it serves      |
| `@astra-obi/shared/equip-tree`  | {@link equipTree}, a project's equipment by system, for a `Tree`       |
| `@astra-obi/shared/equip-kind`  | {@link equipIcon}, {@link equipKind}, the icon and kind of a type      |
| `@astra-obi/shared/by-name`     | {@link byName}, to sort by name: VAV-2 before VAV-10                   |
| `@astra-obi/shared/tz`          | {@link ianaTz}, a project's `tz` as `Intl` expects it                  |

The `@astra-obi/shared` modules work on the server side too. Every type has
a page in the API reference, with each of its members.

## Next

- {@link guides/apps/server}
- {@link guides/apps/projects}
- {@link guides/apps/live}
