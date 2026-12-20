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

An app lives in the `apps/` folder, next to `astra.json`, in a folder named
`app-` and its id. This guide builds an app called Refine, with the id
`refine`, which does a little macrodata refinement for buildings: it sorts
a project's equipment into bins by type, and shows what is in each:

```
my-site/
  astra.json
  apps/
    app-refine/
      app.json
      src/
        client/
          refine-app.ts
          refine.css
          app-icon.svg
          pages/
            home-page.ts
            type-page.ts
        server/
          refine-server.ts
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
  "apps": ["comfort", "equip", "findings", "refine"]
}
```

Astra loads its apps only as it starts, so a change to an app's server
side, or to its `app.json`, needs a restart. A change to its client side
needs only a reload of the page.

Apps appear in the bar down the left side in the order `astra.json` lists
them.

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

Draw the icon in one color on a 32 by 32 grid, shown at 32 pixels: an app
icon, with more to it than the small icons in the rest of Astra. Outlines
take 1.5 pixel strokes, details inside them 0.75, and a half transparent
fill gives a second, lighter tone, such as glass, or a dial's face. Astra
uses it as a stencil and paints it in its own colors: gray, darker on
hover, and the accent color for the current app, in light and dark mode
alike. The colors in the file don't matter, only how opaque each part is,
so cut a part out with a mask rather than painting it in the background
color. An app without an icon gets a plain one.

## Two sides

The client side's module default-exports a class that extends `App`. It
lists the app's pages, and can add a sidebar. See {@link guides/apps/pages}.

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

## Next

- {@link guides/apps/pages}
- {@link guides/apps/server}
