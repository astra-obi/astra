# Routes

Astra's URLs, and how the server and the browser each route them to the code
that answers. The UI is a single-page app: the server serves its pages'
URLs, but the browser draws the pages.

## URLs

| URL                                     | What                                                       |
|-----------------------------------------|------------------------------------------------------------|
| `GET /`                                 | redirects to the project's pages, `/proj/{proj}`           |
| `GET /proj/{proj}`                      | the index page; the client goes to the first app           |
| `GET /proj/{proj}/app/{id}/...`         | an app's pages (the index page; the client shows the page) |
| `GET /static/...`                       | static files: client JS and CSS, brand, each ext's client  |
| `GET /data/proj/{proj}`                 | the project, as JSON                                       |
| `GET /data/type-defs`                   | the type defs, the same for every project                  |
| `GET /auth/signin`                      | the sign-in page; pages redirect to it when signed out     |
| `POST /auth/...`                        | signing in and out (see users.md)                          |
| `GET /data/proj/{proj}/ext/{id}/...`    | an ext's data routes                                       |
| `POST /action/proj/{proj}/ext/{id}/...` | an ext's action routes                                     |

Every URL for a project's pages or data carries its id, `{proj}`, so the
root stays Astra's own: today an instance serves one project, and a `{proj}`
that is not its id is a 404. Exts never handle the id: `ExtClient`'s
`appUrl`, `dataUrl`, and `actionUrl` build their URLs in the current
project, the one in the page's URL.

## Paths

Server routes (`HttpRoute`) and app routes (`AppRoute`) write their paths
in one grammar, so an ext writes both the same way. Each side has its own
matcher, `HttpMod`'s on the server and `Router`'s in the browser:

| Path            | Matches                                                        |
|-----------------|----------------------------------------------------------------|
| `/`             | only the root                                                  |
| `/sources`      | exactly that                                                   |
| `/sources/{id}` | any one segment for `{id}`, given as `args.id`                 |
| `/files/*`      | one or more segments left, joined by `/`, given as `args["*"]` |

A `*` must be the last segment. Paths match decoded: `/a%20b` matches
`/{name}` with `name` `"a b"`. A malformed path throws when it is compiled:
on the server at startup, in the browser when its app is first shown.
The two matchers must agree: a change to the grammar is made in both.

## An ext's URLs

An ext writes its paths relative to itself, and Astra mounts them under a
prefix it owns, so an ext never writes, or sees, the prefix or the project
id:

| Ext declares       | In                    | Mounted under                  | Built by    |
|--------------------|-----------------------|--------------------------------|-------------|
| app routes         | `App.routes` (client) | `/proj/{proj}/app/{id}`        | `appUrl`    |
| GET data routes    | `ExtServer.routes()`  | `/data/proj/{proj}/ext/{id}`   | `dataUrl`   |
| POST action routes | `ExtServer.routes()`  | `/action/proj/{proj}/ext/{id}` | `actionUrl` |

An ext may have app routes, server routes, or both. App routes decide what
to show; server routes decide what is allowed, and do the work: a page reads
and changes things only through server routes, its own or core's.

## Server routes

The server routes every request through `HttpRoute`s: a method, a path, and
the access it needs (see access.md), checked before its handler runs.

```ts
{ method: "GET",  path: "/notes/{id}", access: "read", handler: ... }
{ method: "POST", path: "/notes/{id}", access: "edit", handler: ... }
```

The first route whose path and method match answers. A path no route
matches is a 404; a path with no route for the method is a 405.

## App routes

An app's routes, `AppRoute`s, are each a path, and the page it shows: an
`AppPage` subclass. They are `HttpRoute`'s `path`, and a page in place of
its handler: a page is only ever shown, so it has no method, and it has no
access (below).

```ts
routes: [
  { path: "/",                   page: ProjPage   },
  { path: "/sources/{id}",       page: SourcePage },
  { path: "/sources/{id}/{tab}", page: SourcePage },
  { path: "/{kind}/{id}",        page: EntityPage },
]
```

One page may serve several routes, and tells them apart by what their
paths matched: above, `SourcePage` reads `args.tab`, undefined for its
first route. A page's sub-pages, such as tabs, are routes of their own, so
each has a URL that can be bookmarked, shared, and gone back to. A page
that routes the rest itself can end its path in `*`.

An `AppRoute` is not an `HttpRoute`: its page is live DOM that can update
itself, not a `Response`; and it runs in the browser, which has no
`Request`, and does not load the server package.

App routes have no `access`. Access is per app, and no finer (access.md): the
server checks the user can read the app before it serves any of its pages,
and each server route a page calls checks its own access. A page for a user
who cannot use part of it still shows, and the routes behind that part
refuse them.

## App pages

An `AppPage` is a class, by convention in a file of its own in the client's
`pages/` folder, such as `pages/source-page.ts`. For each navigation, the router makes a new one, given
the ext's client side and what the path matched, and drives it through its
lifecycle:

| Method     | Called                                  | Does                                                |
|------------|-----------------------------------------|-----------------------------------------------------|
| `load()`   | first; async                            | reads what the page shows into its fields; optional |
| `title()`  | after `load()`                          | returns the title, for the browser tab              |
| `render()` | after `load()`, and on each `refresh()` | returns the content                                 |
| `onShow()` | once the content is on the screen       | starts anything live; optional                      |
| `onHide()` | when the page leaves, always            | stops what `onShow()` started; optional             |

A page may use:

| Member          | What                                                                             |
|-----------------|----------------------------------------------------------------------------------|
| `args`          | what the route's path matched, by name                                           |
| `client`        | the ext's `ExtClient`, typed as the ext's own: `AppPage<HelloClient>`            |
| `notFound()`    | throws, so Astra shows Not found: for `load()`, when the args name nothing       |
| `refresh()`     | runs `load()` and `render()` again; the old content stays until the new is ready |
| `every(ms, fn)` | runs `fn` every `ms`, until the page hides                                       |

```ts
export default class SourcePage extends AppPage<HelloClient> {
  #source!: Source;

  async load() {
    const { proj } = await this.client.data();
    this.#source = proj.sources.find((s) => s.id === this.args.id) ?? this.notFound();
  }
  title()  { return this.#source.name; }
  render() { return [el("h1", {}, this.#source.name), ...]; }
  onShow() { this.every(10_000, () => this.refresh()); }
}
```

What the pages of an app share, such as data read once, goes on its
`ExtClient`, which every page has as `client`.

The router shows "Loading..." if `load()` is slow, and the Not found page
for `notFound()`, or for an `HttpError` 404 from a fetch. If `load()`,
`title()`, `render()`, or `onShow()` throws, it shows the Error page. A page
is hidden once, whatever the reason: the user leaves it, another page is
asked for while it loads, or it fails; `onHide()` is called only if
`onShow()` was. Once hidden, its `every()` timers have stopped, and
`refresh()` does nothing.

## Showing a page

The server does not know an app's routes. For any URL under an app's prefix,
it checks the user can read the app, and serves the index page. The browser
then routes the URL itself.

For `/proj/42/app/hello/sources/s.1/points`:

1. **Server:** `GET /proj/{proj}/app/hello/*` matches; for a user who can
   read hello, it answers with the index page.
2. **Client:** the router takes off `/proj/42`, the project, and
   `/app/hello`, which picks the app.
3. **Client:** it matches the rest, `/sources/s.1/points`, against hello's
   routes, in order: `/sources/{id}/{tab}` matches with
   `{ id: "s.1", tab: "points" }`, so it makes a `SourcePage` with those
   args, and shows it. If none matches, it shows Not found.

A link within the current project is then followed in the page, without
a reload, and goes through steps 2 and 3 only. A link to another project,
or to anything not under `/proj/`, such as a data route for a download, is
left to the browser.

So a full load of a page that does not exist, under an app the user can
read, is answered 200 with the index page, and the client shows Not found.
For a signed-in tool, that is fine: no crawler or cache needs the 404.

An ext has no server-drawn HTML pages: its server routes are mounted only
under `/data` and `/action`, and every page is drawn in the browser.
