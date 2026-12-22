---
title: Projects
description: Read a project's spaces, zones, equipment, and points.
---

Every page and route of an app is in a project: one building or site, as
Novant models it. A page reads it with `cx.proj()`, which returns it at
once, since Astra reads it before the page loads. A server route reads it
with `await cx.proj()`.

## The block model

A project is four kinds of things, each answering a different question:

| Kind      | In code  | Answers  | Such as                                 |
| --------- | -------- | -------- | --------------------------------------- |
| Space     | `Space`  | Where    | A building, a floor, a room             |
| Zone      | `Zone`   | How      | An HVAC zone, a lighting zone           |
| Equipment | `Asset`  | What     | An AHU, a VAV, a chiller, a meter       |
| Source    | `Source` | The data | A controller or device, with its points |

Equipment is `Asset` in code, as it is in Novant. Each has an `id`, a
`name`, and a `type`:

| Kind      | Id     | Type, such as |
| --------- | ------ | ------------- |
| Space     | `sp.4` | `room`        |
| Zone      | `z.2`  | `hvac`        |
| Equipment | `a.8`  | `mech.ahu`    |
| Source    | `s.3`  | `bacnet`      |

An id is unique in its project, and the same one Novant uses everywhere, so
an app can keep it, put it in a URL, or send it to its server. A source's
type is its protocol; the rest are Novant's types.

The project has a list and a lookup by id of each kind:

```ts
const proj = this.cx.proj();

const ahus = [...proj.assets()].filter((a) => a.type === "mech.ahu");
const room = proj.space("sp.4");      // undefined if there is none
const n = proj.assetSize();           // how many pieces of equipment
const any = proj.entity("z.2");       // a space, zone, asset, or source
```

## How they connect

Each kind names the others it connects to, by id:

| Field              | On                     | Names                              |
| ------------------ | ---------------------- | ---------------------------------- |
| `parentSpaceId`    | Space                  | The space it is in: a room's floor |
| `parentSpaceId`    | Equipment              | The space it is in                 |
| `containsAssetIds` | Space                  | The equipment in it                |
| `fedByAssetIds`    | Space, Zone, Equipment | The equipment that serves it       |
| `parentZoneIds`    | Space, Equipment       | The zones it belongs to            |
| `parentZoneId`     | Zone                   | The zone it is in                  |
| `feedsSpaceIds`    | Zone                   | The spaces it serves               |
| `sourceIds`        | Equipment              | Its sources, with its points       |
| `parentAssetId`    | Source                 | The equipment it belongs to        |

Spaces form a tree, from the building down to its rooms. Fed by is the flow
from one piece of equipment to the next, which can differ from where each
one is: a chiller feeds an AHU, which feeds VAVs, which feed rooms. A room
in one place can belong to an HVAC zone and a lighting zone at once.

Refine's bin page can show where each piece of equipment is, and what feeds
it:

```ts title="src/client/pages/type-page.ts"
override render(): HTMLElement {
  const proj = this.cx.proj();
  const rows = this.#assets.map((a) => {
    const space = a.parentSpaceId === undefined ? undefined : proj.space(a.parentSpaceId);
    const fedBy = a.fedByAssetIds.flatMap((id) => proj.asset(id)?.name ?? []);
    return html`
      <tr>
        <td>${a.name}</td>
        <td>${space?.name ?? "-"}</td>
        <td>${fedBy.join(", ")}</td>
      </tr>`;
  });
  return html`
    <div>
      <h1>${this.#typeName}</h1>
      <table>
        <tr><th>Name</th><th>In</th><th>Fed by</th></tr>
        ${rows}
      </table>
    </div>`;
}
```

## Types

A type is an id, such as `mech.vav`. Its name, for showing to people, is in
the page's `cx.typeDefs()`, with the types of every kind but sources:

```ts
const type = this.cx.typeDefs().assetTypes.find((t) => t.id === this.args.type);
this.#typeName = type?.name ?? this.args.type;   // "Variable Air Volume Unit"
```

Types are the same in every project. Prefer them to names: a VAV is
`mech.vav` whatever a project calls it.

## Points

Equipment has its data in points, on its sources. `proj.points()` returns a
source's points:

```ts
const points = asset.sourceIds.flatMap((id) => proj.points(id));
const temp = points.find((p) => p.type === "zone_air_temp_sensor");
```

A point's id is its source's, and one more part: `s.3.12` is a point on
`s.3`. A point has:

| Field        | What                                                       |
| ------------ | ---------------------------------------------------------- |
| `id`         | Its id, such as `s.3.12`                                   |
| `name`       | Its name, as its source names it                           |
| `type`       | Novant's type for it, such as `zone_air_temp_sensor`       |
| `kind`       | `num`, `bool`, or `enum`                                   |
| `unit`       | Its unit, such as `°F`, if it has one                      |
| `enumStates` | The name of each value of a `bool` or `enum`, such as `On` |
| `writable`   | Whether it can be written                                  |
| `desc`       | Its description, if it has one                             |
| `props`      | More about it, such as its `mode`: `heating` or `cooling`  |

Find points by their type, not their name: names differ from one project to
the next, and from one controller to the next, but a zone temperature is
`zone_air_temp_sensor` everywhere. A point's own values, now and over time,
are in {@link guides/apps/live}.

## Props

Spaces, equipment, and points have `props`: more about them, as text, keyed
by Novant's prop ids:

```ts
const maker = asset.props["manufacturer"];   // "Trane", or undefined
```

The page's `cx.typeDefs()` names the props of spaces and equipment, in
`spaceProps` and `assetProps`, with the type of each value: text, number,
date, and so on.

## The project itself

`proj.meta` describes the project:

| Field      | What                                                                  |
| ---------- | --------------------------------------------------------------------- |
| `id`       | Its Novant id                                                         |
| `name`     | Its name                                                              |
| `city`     | Where it is, such as "Richmond, VA"                                   |
| `tz`       | Its time zone, which trends and charts use                            |
| `area`     | Its gross floor area, if known                                        |
| `currency` | Its currency, such as "USD": currency props are in cents, or the like |

## Next

- {@link guides/apps/live}
