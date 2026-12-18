# Overview

The architecture of Astra: how the code is laid out, and what each part does.
The specs in this folder are authoritative: when the code and a spec differ,
one of them is a bug.

## Repo layout

```
astra/
  astra.json     public settings: host, port, the exts to load
  .env           secrets (never committed)
  core/          Astra itself
    astra/       the astra command: main.ts
    server/      the server: runs in Node
    client/      the browser UI
    shared/      code run by both server and browser
  dx/            data infrastructure layers
    dx-novant/   the dx for Novant
  exts/          exts, each in an ext-{id} folder
    ext-hello/   an example ext
  var/           written by Astra as it runs: the database (never committed)
```

A sample astra.json:

```json
{
  "host": "127.0.0.1",
  "port": 8080,
  "exts": ["hello"]
}
```

`host` and `port` are where Astra listens; `exts` lists the exts to load, by
id, in order. astra.json is public settings only: secrets go in `.env`.

Each folder under `core/`, `dx/`, and `exts/` is an npm workspace package,
named `@astra-obi/{folder}`. Code imports other packages by name
(`@astra-obi/server/astrad`), never by path. Node runs the TypeScript directly;
there is no build step yet. `tsc` only type-checks, as the first step of
`npm test`: the code may use only TypeScript that strips
(`erasableSyntaxOnly`), and overriding methods are marked `override`. Each
side is checked with only its own globals: Node's for the server, the
command, dxs, exts' servers, and the tests (`tsconfig.server.json`); the
DOM's for the client and exts' clients (`tsconfig.client.json`); neither for
shared, which runs on both (`tsconfig.shared.json`).

## Packages

**astra** is the `astra` command, and handles process concerns: arguments,
prompts, signals, exit codes.

```
astra start            run the server
astra user {action}    manage users (see users.md)
astra help             show usage (also: astra alone)
```

`astra start` builds the `CoreContext`, creates the `Astrad` and starts it,
stops it on a signal, and exits on a startup failure. From source, the npm
scripts run it: `npm run dev` is `astra start`, and `npm run astra {args}` is
any command, such as `npm run astra user add`.

**server** is everything that runs in Node:

- `Env`: where things are on disk: `homeDir` (where astra.json is),
  `extDir` (`{homeDir}/exts`), and `varDir` (`{homeDir}/var`).
- `Config`: what astra.json says.
- `CoreContext` (`cx`): what the server runs with: version, env, config,
  log, secrets, and the projects (`ProjService`). Built once at startup and
  shared by reference; internal: exts never see it.
- `ProjService`: the projects the instance serves, one per dx, each read
  through its own `ProjCache`; and the type defs, the same for every project.
- `Astrad`: the Astra daemon. Owns the lifecycle: `start()` opens the
  database, loads and starts the exts, then serves HTTP; `stop()` closes
  HTTP, stops the exts, then closes the database.
- `SqlDb`, the stores: Astra's database (see [db.md](db.md)). Private to the
  server: `Astrad` holds it, and it is never on `cx`.
- `httpd`, `HttpMod`, `HttpRoute`: the HTTP layer. A mod services requests,
  by default by routing them to `{method, path, access, handler}` routes
  (see [routes.md](routes.md)).
- `RootMod`: Astra's routes (see [routes.md](routes.md)).
- `Ext`, `ExtServer`, `ExtRoute`, `loadExt`: exts on the server (see Exts
  below). There is one `ExtServer` per ext; what varies per request, the
  project, is in the `ExtServerContext` each route handler gets.
- `Dx`: the base class for a data infrastructure layer.
- `Log`, `Secrets`: terminal output and secret lookup.

**client** is the browser UI, with no framework:

- `AstraUi.boot()`: reads the `ClientContext`, builds the shell, starts each
  ext's client side, and shows the page for the URL.
- `ClientContext` (`cx`): what the client runs with, written into the index
  page by the server: the signed-in user (`UserInfo`) and the exts they can
  read (`ExtInfo`).
- `Shell`: the frame around every page: header, app tabs, account menu,
  content.
- `Router`: shows the page for the URL, matched against the app's routes,
  and follows links without a reload (see [routes.md](routes.md)).
- `ExtClient`, `App`, `AppRoute`, `AppPage`: exts in the browser (see Exts
  below, and [routes.md](routes.md)).
- `Comp`: a part of the UI with a lifecycle, which `AppPage` extends (see
  [pages.md](pages.md)).
- `el()`: the DOM helper.

A client type named `XxxInfo` is the client's view of the server's `Xxx`:
`UserInfo` of `User`, `ExtInfo` of `Ext`. It holds only what the server sends
in the `ClientContext`, a subset of the server type: `UserInfo` has no id,
email, or grants. Its fields are all `readonly`, and it is used only in the
client.

**shared** holds the code both sides run: the model's types, and
`Proj`, the project, which resolves each source's points from its
source map. The server sends it to the browser, as it does the
client.

**dx-novant** reads a project's data from Novant, through `@novant/sdk`. A
Novant API key is for one project, so there is a `NovantDx` per key: one in
`NOVANT_API_KEY`, and one in each `NOVANT_API_KEY_{NAME}`, where the name is
only a label. They are taken in `.env` order, and the first is the default
project.

## Exts

An ext adds to Astra: routes on the server, an app in the browser, or both.
An ext is a folder, `{extDir}/ext-{id}`, holding:

- `ext.json`: the ext's identity (`id`, `name`, `version`) and its files.
  Unprefixed fields are the ext's own; `client_` fields are its client side,
  `server_` fields its server side:

  | Field        | What                                                    |
  |--------------|---------------------------------------------------------|
  | `client_js`  | its client module                                       |
  | `client_css` | its stylesheets, a list, in the client module's folder  |
  | `server_js`  | its server module                                       |

- a server module, which default-exports a subclass of `ExtServer`
- a client module, which default-exports a subclass of `ExtClient`, in a
  folder of its own, such as `src/client/`: that folder is the only part of
  the ext served to browsers, and only to users who can read the ext. The
  module may import other files from that folder. Astra refuses an ext whose
  client module is at the top of its folder, whose server module is in the
  client's folder, or whose client files are missing.
- its app's pages, if any, in the client's folder, under `pages/`: an
  `AppPage` per file, named for it, `pages/source-page.ts` for `SourcePage`
  (see [pages.md](pages.md)). This is a convention; Astra does not check
  it.
- stylesheets, if any, in the client's folder. The index page links them in
  its head, so they load with the page. Astra shows each app's page inside
  `<div class="ext-{id}">`, so an ext puts its rules inside
  `@scope (.ext-{id})` to style only its own pages.

astra.json lists the exts to load, by id, in order. At startup `Astrad` loads
each one into an `Ext` and constructs its `ExtServer`. In the browser, boot
imports each client module and constructs its `ExtClient`; an `ExtClient`
whose `app()` returns an `App` gets a tab in the shell; its pages are the
`App`'s routes (see [routes.md](routes.md)).

## URLs

Astra's URLs, and how the server and the browser route them, are in
[routes.md](routes.md).

## Error pages

Astra has two error pages, and every failure shows one of them, so no ext
invents its own:

| Page      | Shown when                                                            |
|-----------|-----------------------------------------------------------------------|
| Not found | no such app or page; a page calls `notFound()`; a fetch is 404        |
| Error     | a fetch fails with another status (5xx); a page throws in the browser |

The client shows them for pages it routes (`error-page.ts`). While a
page's `load()` is slow, the router shows "Loading...", then the page, or
the error page for its failure (see [pages.md](pages.md)). A comp within
the page that fails shows its error in its own box instead. `fetchJson`
throws an `HttpError` carrying the status, so the Error page can say whether
the server or the browser failed; its Details show the error's message.

The server renders the same pages for a full page load: a browser asking for
a page (a GET accepting `text/html`) gets the Not found page for a 404, and
the Error page for a failure, with no details, which stay in the log. A
fetch gets the bare status. The hello ext's Samples show each one.

## Startup

1. `astra start` reads the env, astra.json, and the secrets, builds the dx
   and the `CoreContext`, and creates the `Astrad`.
2. `Astrad.start()` opens the database and migrates it, loads the exts
   astra.json lists, calls each one's `onStart`, then serves HTTP.
3. The index page carries an import map and the `ClientContext`. The client
   reads them, starts each ext's client side, and shows the page.
