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
`@astra-obi/shared`; the app's own by relative path. The browser loads them
as they are, so each import names its file, `.ts` and all.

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

## Pages

A page is a class that extends `Page`. Astra makes a new one for each
visit, then calls its `load()`, if it has one, and its `render()`:

```ts title="src/client/pages/home-page.ts"
import { html } from "@astra-obi/client/dom";
import { Page } from "@astra-obi/client/page";

/** The project's equipment, sorted into bins by type. */
export default class HomePage extends Page {
  override render(): HTMLElement {
    const bins = new Map<string, number>();
    for (const asset of this.cx.proj().assets()) {
      bins.set(asset.type, (bins.get(asset.type) ?? 0) + 1);
    }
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
names from the project need no escaping.

`load()` reads anything the page needs before it renders. Astra shows a
spinner while a slow one runs, and its Error page if it throws. A page whose
`{name}` matches nothing calls `notFound()`, to show the Not found page:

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
| `typeDefs()`                   | The types of equipment and points, with their names |
| `pageUrl(...path)`             | The URL of one of this app's pages                  |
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
app's pages change, so it should follow the URL itself to mark what is
selected. Return `null`, the default, for no sidebar.

Most sidebars are a tree. `Tree` draws one, with the keys and selection a
tree should have; how its items are organized is up to the app:

```ts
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

Equipment's sidebar is a `Tree` of its equipment, by system.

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
matches the rest of Astra, in light and dark mode alike.

## Next

- {@link guides/apps/server}
- {@link guides/apps/projects}
- {@link guides/apps/live}
