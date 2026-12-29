---
title: Energy
description: How Energy finds a building's meters, and what they used.
---

Energy shows the project's meters, and what they use: what each has used
today, its peak demand, and its demand now. Its home page covers every
meter; each meter has a page of its own. The sidebar lists the meters, each
submeter under the meter that feeds it.

Everything Energy shows comes from the project's model in Novant: its
meters, what feeds what, and the points of each meter's sources. Energy
changes nothing in the building.

## Meters

A meter is a piece of equipment of one of Novant's meter types:

| Type               | Meter       |
| ------------------ | ----------- |
| `elec.meter`       | Electricity |
| `mech.gas_meter`   | Gas         |
| `mech.water_meter` | Water       |
| `mech.btu_meter`   | Thermal     |

A meter fed by another meter is its submeter, and shows under it. A meter
fed by more than one shows under the first meter in its fed by list; a meter
fed by no meter is a main meter, at the top. Meters are listed by name, as
people read them: Meter 2 before Meter 10.

Meters are equipment too, so they also show in Equipment, under Meters.

## Points

Energy reads two points of each meter, from any of its sources: its demand
now, and the running total of what it has used. For each, it takes the
first of these types the meter has, from the top:

| Meter       | Demand                 | Running total           |
| ----------- | ---------------------- | ----------------------- |
| Electricity | `elec_power_sensor`    | `elec_energy_sensor`    |
| Thermal     | `thermal_power_sensor` | `thermal_energy_sensor` |
| Gas         | `gas_flow_sensor`      | `gas_energy_sensor`     |
| Water       | `water_flow_sensor`    | `water_volume_sensor`   |

A gas meter with no `gas_energy_sensor` uses its `gas_volume_sensor` for its
running total.

Each reading shows in its point's unit, such as kW and kWh.

## Home

The home page counts the meters: how many are main meters, and how many are
submeters. Then come the tiles of the first main meter (see
{@link guides/use/energy#tiles}), and a chart of every meter's demand today,
each line named for its meter. Meters whose demand is in different units get
a chart each, the unit with the most meters first. The page has at most 3
charts, and each shows at most 8 meters.

Last, a table lists every meter, each submeter indented under the meter that
feeds it:

| Column     | Shows                                                    |
| ---------- | -------------------------------------------------------- |
| Meter      | Its name, a link to its page                             |
| Share      | Its share of what the meter above it used today          |
| Used today | What it has used today                                   |
| Peak today | Its highest demand today                                 |
| Now        | Its demand now                                           |

Under a meter with submeters, a row shows what it used that none of them
measured: "Not submetered". It shows only once Energy knows what the meter
and each of its submeters used.

## Meter page

Each meter's page starts with a breadcrumb of the meters above it, then its
type and name, the space it is in, and what feeds it; a meter feeding it is
a link to its page.

Under that come its tiles, and a chart of its demand. A bar above the chart
picks its range: Today, Yesterday, Week, or Month, the last 7 or 30 days. It
sticks to the top as the page scrolls, and the range picked carries over to
the next meter you open, for the browser tab's session.

If the meter has submeters, a table of them comes last, the same as the
home page's.

## Tiles

| Tile              | Shows                                                |
| ----------------- | ---------------------------------------------------- |
| Used today        | What the meter has used today, against yesterday     |
| Peak demand today | Its highest demand today, against yesterday          |
| Demand now        | Its demand now                                       |

Used and peak are each compared with yesterday by the same time of day, as
a percent up or down. More than yesterday shows in color; less does not.

## Used and peak

Energy works out used and peak from each meter's trends:

- **Used** is the last reading of the running total less the first, over
  the day. A running total that goes down, as when a meter resets, counts as
  nothing used.
- **Peak** is the highest demand of the day, averaged over each 15 minutes.

Days run midnight to midnight in the project's time zone. Trends reach
Novant about once an hour, so today's used and peak are up to an hour
behind. Demand now is read live, about every 10 seconds while a page is
open; if a meter can't be read, its value dims and keeps what it last showed
until it can.

A reading Energy can't work out shows as "–".

## Missing meters

When a meter is missing, or shows no reading, the model is usually why:

- **A meter is missing**: its equipment type is not one of the meter types.
  Check its type in Novant.
- **A submeter shows as a main meter**: it is not fed by the meter above it.
  Add that meter to its fed by list.
- **A meter shows no demand or no use**: none of its sources has a point of
  the types above. Check the point types of its source maps.
- **"Not submetered" is missing**: what the meter, or one of its submeters,
  used today is not known.
