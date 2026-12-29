---
title: Projects
description: Read a project's spaces, zones, equipment, and points.
---

Every page and route of an app is in a project: one building or site, as
Novant models it. A page reads it with `cx.proj()`, which returns it at
once, since Astra reads it before the page loads. A server route reads it
with `await cx.proj()`.

## The block model

A project is five kinds of things, each answering a different question:

| Kind      | In code  | Answers  | Such as                                 |
| --------- | -------- | -------- | --------------------------------------- |
| Space     | `Space`  | Where    | A building, a floor, a room             |
| Zone      | `Zone`   | How      | An HVAC zone, a lighting zone           |
| System    | `System` | Together | A hot water plant, an AHU and its VAVs  |
| Equipment | `Asset`  | What     | An AHU, a VAV, a chiller, a meter       |
| Source    | `Source` | The data | A controller or device, with its points |

Equipment is `Asset` in code, as it is in Novant. Each has an `id`, a
`name`, and a `type`:

| Kind      | Id      | Type, such as |
| --------- | ------- | ------------- |
| Space     | `sp.4`  | `room`        |
| Zone      | `z.2`   | `hvac`        |
| System    | `sys.6` | `water`       |
| Equipment | `a.8`   | `mech.ahu`    |
| Source    | `s.3`   | `bacnet`      |

An id is unique in its project, and the same one Novant uses everywhere, so
an app can keep it, put it in a URL, or send it to its server. A source's
type is its protocol; the rest are Novant's types.

The project, a `Proj` from `@astra-obi/shared/proj`, has a list, a lookup
by id, and a count of each kind:

| Kind      | List        | Lookup       | Count          |
| --------- | ----------- | ------------ | -------------- |
| Space     | `spaces()`  | `space(id)`  | `spaceSize()`  |
| Zone      | `zones()`   | `zone(id)`   | `zoneSize()`   |
| System    | `systems()` | `system(id)` | `systemSize()` |
| Equipment | `assets()`  | `asset(id)`  | `assetSize()`  |
| Source    | `sources()` | `source(id)` | `sourceSize()` |

A lookup returns `undefined` if there is no such thing, and `entity(id)`
looks up any kind. A list is an iterator, so loop over it, or spread it to
filter or sort it:

```ts
const proj = this.cx.proj();

const ahus = [...proj.assets()].filter((a) => a.type === "mech.ahu");
const room = proj.space("sp.4");      // undefined if there is none
const n = proj.assetSize();           // how many pieces of equipment
const any = proj.entity("z.2");       // a space, zone, system, asset, or source
```

The types of what they return, `Space`, `Zone`, `System`, `Asset`, `Source`,
and `Point`, are in `@astra-obi/shared/model`:

```ts
import type { Asset, Point } from "@astra-obi/shared/model";
```

## How they connect

Each kind names the others it connects to, by id:

| Field              | On                       | Names                              |
| ------------------ | ------------------------ | ---------------------------------- |
| `parentSpaceId`    | Space                    | The space it is in: a room's floor |
| `parentSpaceId`    | Equipment                | The space it is in                 |
| `containsAssetIds` | Space                    | The equipment in it                |
| `fedByAssetIds`    | Space, Zone, Equipment   | The equipment that serves it       |
| `fedBySystemIds`   | Space, System, Equipment | The systems that serve it          |
| `parentSystemIds`  | Equipment                | The systems it is part of          |
| `assetIds`         | System                   | The equipment in it                |
| `feedsSystemIds`   | System                   | The systems it serves              |
| `parentZoneIds`    | Space, Equipment         | The zones it belongs to            |
| `parentZoneId`     | Zone                     | The zone it is in                  |
| `feedsSpaceIds`    | Zone, System             | The spaces it serves               |
| `sourceIds`        | Equipment                | Its sources, with its points       |
| `parentAssetId`    | Source                   | The equipment it belongs to        |

Spaces form a tree, from the building down to its rooms. Fed by is the
flow from one piece of equipment to the next, which can differ from where
each one is: a chiller feeds an AHU, which feeds VAVs, which feed rooms. A
room in one place can belong to an HVAC zone and a lighting zone at once.

A space names the space it is in, but not the spaces in it, so find those
by their parent:

```ts
const rooms = [...proj.spaces()].filter((sp) => sp.parentSpaceId === "sp.2");
```

Refine's bin page can show where each piece of equipment is, and what feeds
it:

```ts title="src/client/pages/type-page.ts"
override render(): HTMLElement {
  const proj = this.cx.proj();
  const rows = this.#assets.map((a) => {
    const space = a.parentSpaceId === undefined ? undefined : proj.space(a.parentSpaceId);
    const fedBy = [...a.fedByAssetIds, ...a.fedBySystemIds].flatMap((id) => proj.entity(id)?.name ?? []);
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

## Systems

A system is a group of equipment that works together, such as a hot water
plant, or an AHU and its VAVs. When a whole system feeds something, that is in
`fedBySystemIds`: a VAV is fed air by its AHU, which is in its
`fedByAssetIds`, and hot water by the Hot Water system, not by each of its
pumps. So to find all that feeds a piece of equipment, read both, as the bin
page above does.

A system's `type` says what it carries, such as `air`, `water`, or `elec`, and
its `props` say more: a system of water's `fluid_loop` is `hot_water`,
`chilled_water`, `condenser_water`, or `domestic_hot_water`, and a system of
air's `air_stream` is `outside` or `exhaust`, if it is either.

A system lists its equipment, in no set order, but not what each piece does in
it. For that, use `systemParts()`:

```ts
import { systemParts } from "@astra-obi/shared/systems";

for (const system of proj.systems()) {
  const { assets, head, makers, pumps, serves } = systemParts(proj, system);
  console.log(system.name, serves.map((a) => a.name));
}
```

- `assets` is all its equipment, in the order to list it: an AHU, then its
  VAVs, or boilers, then their pumps.
- `head` is the piece the rest of a system of air hangs under, such as its
  AHU. Outside air and exhaust have none.
- `makers` are what makes the water of a system of water, such as its boilers,
  and `pumps` are what moves it.
- `serves` is what the system feeds, such as an AHU's VAVs, or everything
  with a hot water coil.

A project has only the systems set up for it in Novant, and may have none, so
an app should still show equipment that is in no system.

## Types

A type is an id, such as `mech.vav`. Its name, for showing to people, is in
the page's `cx.typeDefs()`, with the types of every kind but sources:

```ts
const type = this.cx.typeDefs().assetTypes.find((t) => t.id === this.args.type);
this.#typeName = type?.name ?? this.args.type;   // "Variable Air Volume Unit"
```

Types are the same in every project. Prefer them to names: a VAV is
`mech.vav` whatever a project calls it.

`cx.typeDefs()` lists every type of space, zone, system, and equipment, so an
app can look one up, or show a list to pick from. All but equipment have only
a few:

| Kind   | Types                                                               |
| ------ | ------------------------------------------------------------------- |
| Space  | `building`, `floor`, `wing`, `room`, `outdoor`, `generic`           |
| Zone   | `hvac`, `lighting`, `iaq`, `occupancy`, `access`, `fire`, `generic` |
| System | `air`, `water`, `steam`, `refrig`, `elec`, `light`, `generic`       |

A room is a space of type `room`. Equipment has many more, each starting
with its service, such as `mech.` for mechanical and `elec.` for
electrical:

| Type           | Equipment                |
| -------------- | ------------------------ |
| `mech.ahu`     | Air handling unit        |
| `mech.vav`     | Variable air volume unit |
| `mech.fcu`     | Fan coil unit            |
| `mech.rtu`     | Roof top unit            |
| `mech.chiller` | Chiller                  |
| `mech.boiler`  | Boiler                   |
| `mech.pump`    | Pump                     |
| `elec.meter`   | Electrical meter         |
| `generic`      | Anything else            |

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
`zone_air_temp_sensor` everywhere. Point types are not in `cx.typeDefs()`;
these are some an app often needs:

| Type                        | Point                                          |
| --------------------------- | ---------------------------------------------- |
| `zone_air_temp_sensor`      | A zone's temperature                           |
| `zone_air_temp_setpoint`    | A zone's setpoint; its `props.mode` says which |
| `zone_air_humidity_sensor`  | A zone's relative humidity                     |
| `zone_co2_sensor`           | A zone's CO₂                                   |
| `zone_occ_sensor`           | Whether a zone is occupied                     |
| `discharge_air_temp_sensor` | The temperature of the air a unit supplies     |
| `outside_air_temp_sensor`   | The temperature outside                        |
| `discharge_fan_run_sensor`  | Whether a unit's supply fan runs               |
| `elec_power_sensor`         | Electric power, now                            |
| `elec_energy_sensor`        | Electric energy, a running total               |

A point's own values, now and over time, are in {@link guides/apps/live}.

## Props

Spaces, systems, equipment, and points have `props`: more about them, as text,
keyed by Novant's prop ids:

```ts
const maker = asset.props["manufacturer"];   // "Trane", or undefined
```

The page's `cx.typeDefs()` names the props of spaces, systems, and equipment,
in `spaceProps`, `systemProps`, and `assetProps`, with the type of each value:
text, number, date, and so on. In a page, `formatProp()` uses that to turn a
value into text to show:

```ts
import { formatProp } from "@astra-obi/client/format-prop";

const def = cx.typeDefs().assetProps.find((d) => d.id === "expected_life")!;
const life = formatProp(def, asset.props[def.id], proj);   // "20 years"
```

## The project itself

`proj.meta` describes the project:

| Field            | What                                                                  |
| ---------------- | --------------------------------------------------------------------- |
| `id`             | Its Novant id                                                         |
| `name`           | Its name                                                              |
| `city`           | Where it is, such as "Richmond, VA"                                   |
| `tz`             | Its time zone, which trends and charts use                            |
| `area`           | Its gross floor area, if known                                        |
| `currency`       | Its currency, such as "USD": currency props are in cents, or the like |
| `localeTempUnit` | Its unit for temperatures, "F" or "C", from where it is               |

Some projects publish temperatures in °C where people use °F, or a mix of
the two. In pages, Astra converts them all to the project's
`localeTempUnit`: each point's `unit`, its live values, and its trends. So a
page never needs to convert a temperature, only to show it with its point's
`unit`. Other units are left as published, and so is everything an app's
server side reads: see {@link guides/apps/server}.

## Next

- {@link guides/apps/live}
