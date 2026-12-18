# Access

What a user can see and do in Astra, and how the server enforces it.

Astra's users are Astra's own: they sign in to Astra, and are separate from
Novant's users. Astra reaches each Novant project with that project's API key,
from `.env`, whatever user is signed in. A user's level is the same in every
project the instance serves.

## Levels

Access is one of three levels. Each level includes the ones below it:

| Level     | Can                                                    |
|-----------|--------------------------------------------------------|
| `read`    | see pages and data                                     |
| `edit`    | change Astra's own data: notes, work orders, ...       |
| `control` | change the building: commands, overrides, schedules    |

The level names follow Novant's, but they are Astra's: a user's level in Astra
has nothing to do with any Novant account.

## The dx's limit

Each project has its own dx, and the dx's credentials (for Novant, the
project's API key) cap what Astra can do through it, whatever a user's level.
When Astra starts, each dx reports the level its credentials allow: `read`,
`edit`, or `control` (Novant returns it for the key). The startup log shows
it. So the cap can differ from one project to the next.

A user's effective access to a building is the lower of their level and its
dx's: with a read-only key, no user can control that building, even with
`control`, and the UI does not offer them controls.

This cap applies only to what goes through the dx. Astra's own data, such as
notes, is limited by the user's level alone.

## Grants

A user's access is a default level, plus a grant for any app that differs.

The **default level** is required, and is at least `read`: it covers core data
not in any app, and every app without a grant. So every user can see the
building's core data, and every app, unless a grant says otherwise. A new user
starts at `read`.

A **grant** sets a user's level on one app, over their default: higher, lower,
or `deny`, which refuses them the app: no tab, and its routes refuse them.

```
default  read
hello    control    raised: can control the building through hello
acme     deny       refused: no tab, no routes
```

A user may be an **admin**. An admin has `control` on every app, and is the
only one who can reach settings and user management. The dx's limit still
applies: an admin cannot do more through the dx than its credentials allow.

Access is granted per app, and no finer: not per space, zone, or equipment,
nor per part of an app.

## Routes

Every route says what it needs, in its required `access` field (for routes'
paths, and how pages are routed, see [routes.md](routes.md)):

```ts
{ method: "GET",  path: "/",       access: "public",  handler: indexPage }
{ method: "GET",  path: "/status", access: "read",    handler: ... }
{ method: "POST", path: "/sync",   access: "edit",    handler: ... }
{ method: "POST", path: "/fan",    access: "control", handler: ... }
```

| Access    | Who may call the route                                      |
|-----------|-------------------------------------------------------------|
| `public`  | anyone, signed in or not                                    |
| `user`    | anyone signed in, whatever their levels                     |
| `read`    | an admin, or a user with at least `read` on the route's app |
| `edit`    | an admin, or a user with at least `edit` on the route's app |
| `control` | an admin, or a user with `control` on the route's app       |
| `admin`   | an admin                                                    |

`access` has no default: a route without one does not compile, so every route
states its access on purpose.

A route's app is where it is mounted, not something the route says: an ext's
routes are checked against that ext's app, and core routes (such as
`/data/proj/{proj}`) against the user's default level. So an ext's route says only
`access: "edit"`.

A `GET` route never changes anything, whatever its access: anything that
changes state is a `POST`.

## Enforcement

`HttpMod` checks a route's access before it calls the route's handler, so a
handler runs only for a user allowed to call it:

| Request                      | Response           |
|------------------------------|--------------------|
| not signed in, not `public`  | `401 Unauthorized` |
| signed in, without access    | `403 Forbidden`    |

Astra decides access, and exts do not: an ext's handler is not given the
user, so it cannot check access itself, or get it wrong. The finest an ext
can draw the line is one route at one level, such as a `GET` at `read` and a
`POST` at `edit`.

## In the UI

The shell shows a tab only for the apps a user can read. Opening an app the
user cannot read shows "No access".
