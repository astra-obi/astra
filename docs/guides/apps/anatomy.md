---
title: Anatomy of an app
description: The files an app is made of, and how Astra finds and loads them.
---

Everything Astra shows is an app: Equipment is one, and yours are built the
same way. An app is a folder with an `app.json` that describes it, a client
side that runs in the browser and shows its pages, and, if it needs one, a
server side that runs in Astra's server and answers its own HTTP routes.

Apps are written in TypeScript, with no build step: Astra strips the types
as it loads or serves each file.

## The folder

An app lives in the `apps/` folder of your copy of Astra, the one
{@link guides/start/install} cloned, next to `astra.json`, in a folder named
`app-` and its id. The guides show the parts of an example app called
Refine, with the id `refine`, which does a little macrodata refinement for
buildings: it sorts a project's equipment into bins by type, and shows what
is in each. Its code comes in pieces, each to explain one thing; for whole
apps, read {@link guides/apps/anatomy#built-in-apps | the built-in apps}.
Its folder:

```
astra/
  astra.json
  apps/
    app-refine/
      app.json
      package.json
      src/
        client/
          refine-app.ts
          bins.ts
          refine.css
          app-icon.svg
          pages/
            home-page.ts
            type-page.ts
        server/
          refine-server.ts
      test/
        refine.test.ts
```

The client side is in a folder of its own, here `src/client/`, which Astra
serves to browsers: anything in it can be read by anyone who can use the
app. Its stylesheets and icon go there too. The server side goes anywhere
else, never in the client folder: Astra refuses to load an app that puts it
there.

## Turn it on

List the app's id in `astra.json`, then restart Astra:

```json title="astra.json"
{
  "apps": ["comfort", "equip", "energy", "findings", "trends", "refine"]
}
```

Astra loads its apps only as it starts, so a change to an app's server
side, or to its `app.json`, needs a restart. A change to its client side
needs only a reload of the page.

Apps appear in the bar down the left side in the order `astra.json` lists
them.

## Develop

Astra runs TypeScript as it is, with no build step: Node runs the server
side, and the browser is sent the client side with its types taken out.
So an app is written in TypeScript, but only for checking, and its imports
name `.ts` files.

A `package.json` is optional, but Astra's own apps have one, so tools and
editors know the app's name and what it uses:

```json title="apps/app-refine/package.json"
{
  "name": "@astra-obi/app-refine",
  "private": true,
  "type": "module",
  "exports": {
    "./app.json": "./app.json",
    "./*": "./src/*.ts"
  },
  "dependencies": {
    "@astra-obi/client": "*",
    "@astra-obi/server": "*",
    "@astra-obi/shared": "*"
  }
}
```

Run `npm install` after adding one, at the top of the copy. Leave out
`@astra-obi/server` if the app has no server side.

`npm run typecheck` checks every app with the rest of Astra: its client
folder as browser code, and the rest of its `src/` and its `test/` folder
as Node code.

Tests go in the app's `test/` folder, named `*.test.ts`, and use Node's own
`node:test`. Pages need a browser, so keep what is worth testing in plain
functions, apart from them, as Refine keeps its sorting in `bins.ts`:

```ts title="apps/app-refine/test/refine.test.ts"
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Asset } from "@astra-obi/shared/model";
import { binsOf } from "../src/client/bins.ts";

test("equipment is sorted into bins by type", () => {
  const assets = [
    { type: "mech.vav" }, { type: "mech.ahu" }, { type: "mech.vav" },
  ] as Asset[];
  assert.deepEqual([...binsOf(assets)], [["mech.vav", 2], ["mech.ahu", 1]]);
});
```

`npm test` checks types, then runs every test, the apps' among them.

## app.json

```json title="apps/app-refine/app.json"
{
  "id": "refine",
  "name": "Refine",
  "icon": "src/client/app-icon.svg",
  "version": "0.1.0",
  "astra": "*",
  "app": "src/client/refine-app.ts",
  "app_css": ["src/client/refine.css"],
  "server": "src/server/refine-server.ts"
}
```

Paths are relative to the app's folder.

| Field     | Required | What                                                     |
| --------- | -------- | -------------------------------------------------------- |
| `id`      | Yes      | Lowercase letters, digits and dashes; matches the folder |
| `name`    | Yes      | The name users see, in the apps bar and the browser tab  |
| `icon`    | No       | An SVG in the client folder, for the apps bar            |
| `version` | Yes      | The app's version, such as "1.0.0"                       |
| `astra`   | No       | The Astra versions it works with; not checked yet        |
| `app`     | Yes      | The client side's module, in a folder of its own         |
| `app_css` | No       | Stylesheets, in the client folder, in load order         |
| `server`  | No       | The server side's module, outside the client folder      |

Astra refuses to start if `app.json` has a field it does not know, or if a
file it names is missing, and says which and why.

### The icon

Draw the icon as a tile in full color on a 32 by 32 grid, shown at 32
pixels. Fill the whole square with the tile, its corners rounded 8 pixels,
and put one simple white shape on it: a few bold parts, with lines 2 pixels
or thicker and gaps of at least 1.5, so it stays crisp at that size. Astra
shows the file as it is, in light and dark mode alike, so pick colors that
hold up on both. Don't draw a shadow, outline, or highlight for the current
app: Astra adds its own. An app without an icon gets a plain one.

## Client and server

The client side's module default-exports a class that extends `App`. It
lists the app's pages, and can add a sidebar. See {@link guides/apps/client}.

The server side's module default-exports a class that extends `AppServer`.
It lists the app's HTTP routes, which its pages call for data. See
{@link guides/apps/server}.

The two sides never share memory: one runs in the browser, the other in
Astra's server, and neither remembers what the other does. A page knows
only what the server's routes tell it.

An app with nothing to do on the server leaves out `server`: Equipment has
no server side.

## URLs

Every page and route of an app is in a project, so its URLs name one:

| Side   | URL                                  |
| ------ | ------------------------------------ |
| Client | `/proj/{proj}/app/{id}/{path}`       |
| Server | `/app/{id}/proj/{proj}/{path}`       |

An app names only `{path}`; Astra adds the rest, and the context it hands
the app builds full URLs for it.

## Access

Each user has an access level for each app: read, edit, or control, or
none. Users see an app, and can open its pages, with read access or more.
Each server route says what it needs. See
{@link guides/apps/server#access}.

## Built-in apps

Astra's own apps are built the same way, in its `apps/` folder, and are
whole apps to learn from. Each shows some things best:

| Folder         | Shows                                                               |
| -------------- | ------------------------------------------------------------------- |
| `app-equip`    | A sidebar tree that follows the URL; live values; an asset's charts |
| `app-trends`   | A tree with checkboxes to pick points; charts grouped by unit       |
| `app-energy`   | Meters and their submeters; usage over time; tested plain functions |
| `app-findings` | Pages for a range of months, and for one item; safe Markdown        |
| `app-comfort`  | A server side that caches trends for everyone; summary popups       |

Comfort is the only one with a server side. Each keeps its logic in plain
functions, apart from its pages, with tests in its `test/` folder.

## Next

- {@link guides/apps/client}
- {@link guides/apps/server}
- {@link guides/apps/projects}
- {@link guides/apps/live}
- {@link guides/apps/agents}
