# Pages

How the browser draws Astra's UI: comps, parts of it with a lifecycle; and
app pages, the comps routes show. For how a URL finds its page, see
[routes.md](routes.md).

Astra has no UI framework. A comp's content is plain DOM, built with
`el()`; Astra drives each comp's lifecycle, and nothing else: no
reactivity, no re-render diffing, no templates. A comp that changes
renders again, or updates the nodes it keeps.

## Comps

A `Comp` is a part of the UI that loads its own data, or is live: a chart
that reads its history, a table of points whose values update. A part that
only shows what it is given needs no lifecycle, and is a function that
returns a `Node`.

Astra calls a comp's lifecycle methods; the comp overrides those it needs:

| Method     | Called                                       | Does                                                    |
|------------|----------------------------------------------|---------------------------------------------------------|
| `load()`   | first; async                                 | reads what the comp shows into its fields; optional     |
| `render()` | after `load()`, and on each `refresh()`      | returns the content, which fills the comp's box         |
| `onShow()` | once the content is on the screen            | starts anything live; optional                          |
| `onHide()` | when the comp leaves the screen, always      | stops what `onShow()` started; optional                 |

A comp may use:

| Member          | What                                                                                       |
|-----------------|--------------------------------------------------------------------------------------------|
| `mount(child)`  | adds a child comp, and returns its box, for `render()` to put in the content               |
| `refresh()`     | runs `load()` and `render()` again; the old content stays until the new is ready           |
| `every(ms, fn)` | runs `fn` every `ms`, until the comp hides                                                 |

`load()`, `onShow()`, and `onHide()` are marked `override` where a comp
has them: the type check (`noImplicitOverride`) then catches a misspelled
one, which Astra would otherwise never call. `render()`, and a page's
`title()`, are abstract: a comp without them does not compile.

```ts
export class LivePoints extends Comp {
  readonly #query: string;
  readonly #points: Point[];
  #values: PointVal[] = [];

  constructor(sourceId: string, points: Point[]) {
    super();
    this.#query = `?source_id=${encodeURIComponent(sourceId)}`;
    this.#points = points;
  }
  override async load() { this.#values = await fetchJson(projDataUrl("values") + this.#query); }
  render()              { return [this.#table()]; }
  override onShow()     { this.every(10_000, () => this.#update()); }
}

// in a page's render(): the points come from the project
body.push(el("h2", {}, "Points"), this.mount(new LivePoints(source.id, proj.points(source.id))));
```

### Children

A comp mounts its children in `render()`, each into a box of its own, a
`<div class="astra-comp">`:

- **Loading:** a child loads as soon as it is mounted, alongside its
  siblings, and does not hold up its parent: the parent shows, and the
  child's box shows "Loading..." if it is slow.
- **Showing:** a child shows once it has rendered and its parent has
  shown.
- **Hiding:** a child hides when its parent hides, children first; and
  when its parent renders again, the children of the last render hide.
  A comp hides once, and never shows again: a new render mounts new
  children.
- **Failing:** if a child's `load()`, `render()`, or `onShow()` throws, it
  hides, and its box shows an error in place of its content. The rest of
  the page carries on.

`onHide()` is called only if `onShow()` was: a comp that hides while it
loads was never shown. Once hidden, its `every()` timers have stopped, and
`refresh()` does nothing.

A comp has no ext's client: one in core, such as a chart, belongs to no
ext. A comp that needs the client takes it in its constructor.

## App pages

An `AppPage` is a comp that a route shows, as the whole page (see App
routes in [routes.md](routes.md)). By convention it is in a file of its own
in the client's `pages/` folder, such as `pages/source-page.ts`.

For each navigation, the router makes a new one, given the ext's client
side and what the path matched. It loads it, showing "Loading..." if it is
slow, renders it, puts it on the screen inside `<div class="ext-{id}">`,
and shows it; it hides it before it shows the next page.

Over a comp, a page has:

| Member       | What                                                                              |
|--------------|-----------------------------------------------------------------------------------|
| `client`     | the ext's `ExtClient`, typed as the ext's own: `AppPage<HelloClient>`             |
| `args`       | what the route's path matched, by name                                            |
| `title()`    | returns the title, for the browser tab; called after each `render()`              |
| `notFound()` | throws, so Astra shows Not found: for `load()`, when the args name nothing        |

```ts
export default class SourcePage extends AppPage<HelloClient> {
  #source!: Source;
  #points!: Point[];

  override async load() {
    const { proj } = await this.client.data();
    this.#source = proj.sources.find((s) => s.id === this.args.id) ?? this.notFound();
    this.#points = proj.points(this.#source.id);
  }
  title()  { return this.#source.name; }
  render() { return [el("h1", {}, this.#source.name), this.mount(new LivePoints(this.#source.id, this.#points))]; }
}
```

What the pages of an app share, such as data read once, goes on its
`ExtClient`, which every page has as `client`.

A page fails differently from a child comp: if its `load()`, `title()`,
`render()`, or `onShow()` throws, the router shows its Error page in place
of the whole page; for `notFound()`, or an `HttpError` 404 from a fetch, its
Not found page (see Error pages in overview.md).

## Frameworks

An ext may draw a page, or a comp, with a UI framework of its own: the
comp's lifecycle is where any framework mounts. It renders a host element,
mounts the framework into it in `onShow()`, and unmounts it in `onHide()`:

```ts
class ChartPage extends AppPage {
  #host = el("div");
  #root?: Root;

  title()           { return "Chart"; }
  render()          { return [this.#host]; }
  override onShow() { this.#root = createRoot(this.#host); this.#root.render(view()); }
  override onHide() { this.#root?.unmount(); }
}
```

The ext ships the framework itself, built into its client files; Astra
neither provides nor knows it. Its pages should use Astra's CSS tokens, so
they look like the rest.
