---
title: Server side
description: Give an app HTTP routes, and call them from its pages.
---

An app's server side is a class that extends `AppServer`, default-exported
from the module `app.json` names in `server`. Its routes answer HTTP
requests, which its pages make for data:

```ts title="src/server/refine-server.ts"
import { AppServer } from "@astra-obi/server/app-server";
import type { AppServerRoute } from "@astra-obi/server/app-server-route";

export default class RefineServer extends AppServer {
  override routes(): AppServerRoute[] {
    return [
      // GET /app/refine/proj/{proj}/bins: the project's
      // equipment, sorted into bins by type, and counted
      {
        method: "GET",
        path: "/bins",
        access: "read",
        handler: async (req, args, cx) => {
          const bins: Record<string, number> = {};
          for (const asset of (await cx.proj()).assets()) {
            bins[asset.type] = (bins[asset.type] ?? 0) + 1;
          }
          return Response.json(bins);
        },
      },
    ];
  }
}
```

Server code runs in Node, so it can use Node's modules, and imports
Astra's by name, from `@astra-obi/server` and `@astra-obi/shared`.

## Routes

A route has a method, a path, the access it needs, and a handler:

| Field     | What                                                        |
| --------- | ----------------------------------------------------------- |
| `method`  | `GET`, `POST`, `PUT`, `PATCH`, or `DELETE`                  |
| `path`    | The path, relative to the app's routes in the project       |
| `access`  | Who may call it; see {@link guides/apps/server#access}      |
| `handler` | A function given the request, its args, and a context       |

A route's `path` is relative to the app's routes in the current project,
so `/bins` in project 101 is `/app/refine/proj/101/bins`. Paths match as
pages' do: `{name}` matches one segment, as `args.name`, and a last `*`
matches the rest, as `args["*"]`. The first route whose path and method
match answers. A path no route has is a 404; a path with a route only for
other methods is a 405; and a `GET` route answers `HEAD` too.

## Handlers

A handler takes the request, the args its path matched, and a context, and
returns a standard `Response`, or a promise of one:

```ts
// GET /app/refine/proj/{proj}/bins/{type}: one bin, the
// names of the project's equipment of one type
{
  method: "GET",
  path: "/bins/{type}",
  access: "read",
  handler: async (req, args, cx) => {
    const names = [...(await cx.proj()).assets()]
      .filter((a) => a.type === args.type)
      .map((a) => a.name);
    if (names.length === 0) {
      return Response.json({ error: "no-such-bin" }, { status: 404 });
    }
    return Response.json(names);
  },
},
```

The context has the project the request is for, its data, and a log:

| Member                  | What                                             |
| ----------------------- | ------------------------------------------------ |
| `proj()`                | The project: spaces, zones, systems, equipment   |
| `vals(sources, types?)` | The current values of sources' points, in a list |
| `trends(query)`         | Trend data of points, over whole days            |
| `log`                   | Astra's log                                      |

The request is a standard `Request`: read its query from
`new URL(req.url).searchParams`, and its body with `await req.json()`.

## Read data

A handler reads current values and trends through its context, from the
project the request is for. `vals()` reads every point of each source, or
only those of the point types given:

```ts
const temps = await cx.vals(["s.3", "s.4"], ["zone_air_temp_sensor"]);
```

`trends()` reads whole days, in the project's time zone, at the interval
asked for:

```ts
const week = await cx.trends({
  pointIds: ["s.3.12", "s.3.14"],
  startDate: "2026-12-14",
  endDate: "2026-12-20",
  interval: "15min",
});
```

It returns a {@link TrendFrame}: the time of each sample, in `ts`, and
each point's values, one for each time:

```ts
week.vals("s.3.12");                       // [72.1, 72.4, null, ...]
week.each("s.3.12", (ts, val) => {});      // with the time of each
```

A value is `null` if there is none at a time, and `"na"` if it was not a
number. A query the data source refuses, such as a span longer than it keeps,
throws. Each call reads the data source, so an app that reads the same
data often should keep what it read, for as long as it stays fresh enough.

Temperatures here are as published, each in its point's `unit`, which may be
°C in a project whose pages show °F: Astra converts what a page reads
through its own context, not what your routes send it. So if a route sends
temperatures, send the unit of each too.

For a failure the page should handle, return the status, with a JSON body
whose `error` says what went wrong, as above. A handler that throws answers
500, and Astra logs the error: let it, for a failure that's a bug.

## Access

Each route says who may call it. Users have a level of access to each app:
read, edit, or control. A route that needs a level refuses anyone with
less:

| `access`  | Who may call it                                         |
| --------- | ------------------------------------------------------- |
| `read`    | Users who can see the app                               |
| `edit`    | Users who can change the project's data through the app |
| `control` | Users who can change the building through the app       |
| `user`    | Anyone signed in, whatever their access to the app      |
| `admin`   | Admins only                                             |
| `public`  | Anyone, signed in or not                                |

Changing the building means commands, overrides, and schedules.

There is no way yet to give a user `edit` or `control`: everyone has `read`,
and admins have every level. So for now, only admins can call a route that
needs more than `read`.

Give each route the least it needs: `read` for one that only reads.

A request that is not signed in gets a 401, and one without the access a
403. A route other than `GET` also refuses a request from another site, so
another site's page can't call it with a user's session.

## Call it from a page

A page calls its app's routes with `cx.fetchJson()`, by the route's path.
It reads the body as JSON, and throws if the status is not ok, which, from
`load()`, shows Astra's Error page, or its Not found page for a 404:

```ts title="src/client/pages/home-page.ts"
import { html } from "@astra-obi/client/dom";
import { Page } from "@astra-obi/client/page";

/** The project's equipment, sorted into bins by the server. */
export default class HomePage extends Page {
  #bins: Record<string, number> = {};

  override async load(): Promise<void> {
    this.#bins = await this.cx.fetchJson<Record<string, number>>("/bins");
  }

  override render(): HTMLElement {
    const rows = Object.entries(this.#bins).map(([type, n]) => html`
      <li><a href="${this.cx.pageUrl(type)}">${type}</a>: ${n}</li>`);
    return html`
      <div>
        <h1>Bins</h1>
        <ul>${rows}</ul>
      </div>`;
  }
}
```

To send data, pass the rest of the request as you would to `fetch()`:

```ts
await this.cx.fetchJson("/notes", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ text }),
});
```

To handle a failure in the page instead, catch the `HttpError` it throws,
from `@astra-obi/client/fetch-json`: its `status` is the response's, and
its `code` the body's `error`. A session that has ended takes the user to
sign in, and back.

## Start and stop

Astra calls `onStart()` once as it starts, before it answers any request,
and `onStop()` as it stops, after the last. Use them for anything the app
sets up and must tidy away:

```ts
override async onStart(): Promise<void> {
  this.log.info("refine: the work is mysterious and important");
}
```

`this.app` is the app's `app.json`, and `this.log` Astra's log.

## Modules

These are the modules a server side can import:

| Module                                 | Has                                                      |
| -------------------------------------- | -------------------------------------------------------- |
| `@astra-obi/server/app-server`         | {@link AppServer}                                        |
| `@astra-obi/server/app-server-route`   | {@link AppServerRoute}, its handler and args             |
| `@astra-obi/server/app-server-context` | {@link AppServerContext}, a handler's `cx`               |
| `@astra-obi/server/app-def`            | {@link AppDef}, the app's `app.json`                     |
| `@astra-obi/server/access`             | {@link AccessLevel}, {@link RouteAccess}                 |
| `@astra-obi/server/log`                | {@link Log}                                              |
| `@astra-obi/shared/proj`               | {@link Proj}, the project                                |
| `@astra-obi/shared/model`              | {@link Point}, {@link PointVal}, {@link TrendQuery}, ... |
| `@astra-obi/shared/trend-frame`        | {@link TrendFrame}, as `cx.trends()` returns             |
| `@astra-obi/shared/systems`            | {@link systemParts}, what a system is made of and serves |
| `@astra-obi/shared/by-name`            | {@link byName}, to sort by name: VAV-2 before VAV-10     |
| `@astra-obi/shared/tz`                 | {@link ianaTz}, a project's `tz` as `Intl` expects it    |

Every type has a page in the API reference, with each of its members.

## Next

- {@link guides/apps/projects}
- {@link guides/apps/live}
