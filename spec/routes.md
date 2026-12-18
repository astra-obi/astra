# Routes

Astra's URLs, and how the server and the browser each route them to the code
that answers. The UI is a single-page app: the server serves its pages'
URLs, but the browser draws the pages.

## URLs

| URL                                     | What                                                       |
|-----------------------------------------|------------------------------------------------------------|
| `GET /`                                 | redirects to the first project's pages, `/proj/{proj}`     |
| `GET /proj/{proj}`                      | the index page; the client goes to the first app           |
| `GET /proj/{proj}/app/{id}/...`         | an app's pages (the index page; the client shows the page) |
| `GET /static/...`                       | static files: client, shared, brand, each ext's client     |
| `GET /data/projs`                       | the projects served, in order: the id, name, city of each  |
| `GET /data/proj/{proj}`                 | the project, as JSON, with its source maps, so its points  |
| `GET /data/proj/{proj}/values`          | a source's current values: `?source_id=s.1`                |
| `GET /data/proj/{proj}/trends`          | points' trend data: `?point_ids=...&start_date=...`        |
| `GET /data/type-defs`                   | the type defs, the same for every project                  |
| `GET /auth/signin`                      | the sign-in page; pages redirect to it when signed out     |
| `POST /auth/...`                        | signing in and out (see users.md)                          |
| `GET /data/proj/{proj}/ext/{id}/...`    | an ext's data routes                                       |
| `POST /action/proj/{proj}/ext/{id}/...` | an ext's action routes                                     |

Every URL for a project's pages or data carries its id, `{proj}`, so the
root stays Astra's own. An instance serves one project per API key (see
overview.md), the first being the default, and a `{proj}` it does not serve
is a 404; while some project cannot be read, a 503, since it may be that one. Exts never handle the id: `ExtClient`'s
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
`AppPage` subclass (see [pages.md](pages.md)). They are `HttpRoute`'s
`path`, and a page in place of its handler: a page is only ever shown, so
it has no method, and it has no access (below).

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
