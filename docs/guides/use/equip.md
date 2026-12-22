---
title: Equipment
description: How Equipment sorts a building's equipment by system and kind.
---

Equipment shows every piece of equipment in the project: what kind it is,
which system it belongs to, and what its points read now and over time. Its
home page is an overview of all of it; each piece has a page of its own.
The sidebar lists the equipment by system, then the rest by type.

Everything Equipment shows comes from the project's model in Novant: its
equipment, what feeds what, and the points of each piece's sources.
Equipment changes nothing in the building.

## Home

The home page counts the project's equipment, with how many kinds and
systems it makes, over a bar of its mix by kind.

Under it, a tile for each kind counts its pieces, the kind with the most
first. Click a tile to see that kind's equipment by type, each a link to its
page.

Last, each system is listed from its top: the top's name and type, a chip
for each kind of equipment in the system, and how many pieces it has, its top
included.

## Kinds

Each piece of equipment is of one kind, by its Novant type. Its icon, in the
sidebar and on its page, is its kind's.

| Kind     | Types such as                                                  |
| -------- | -------------------------------------------------------------- |
| Air      | AHUs, RTUs, DOAS, VAVs, fan coils, dampers, filters, ERVs      |
| Fans     | Fans                                                           |
| Heating  | Boilers, furnaces, unit heaters, radiators, hot water coils    |
| Cooling  | Chillers, cooling towers, condensing units, chilled beams      |
| Water    | Pumps, valves, heat exchangers, tanks                          |
| Meters   | Electric, gas, water, and BTU meters                           |
| Sensors  | Sensors, thermostats, IAQ and occupancy sensors                |
| Controls | Controllers and VFDs                                           |

A type in none of these goes by its service: Electrical for an `elec` type,
Lighting for `light`, Fire for `fire`, and Security for `sec`. Any other is
Other.

## Systems

A system is the equipment that one piece at its top feeds, as the model's
fed by lists say: a chiller feeding AHUs, each feeding its VAVs.

- Each piece sits under the first piece in its fed by list. A VAV fed by an
  AHU and by the boiler serving its reheat shows once, under whichever is
  listed first.
- A top is a piece fed by nothing in the project, that feeds something.
- A piece that is in no system, such as a top that feeds nothing, shows in
  the sidebar under its type instead.

Systems and types are listed by name, as people read them: VAV-2 before
VAV-10.

## Equipment page

Each piece's page starts with a breadcrumb of the system above it, then its
type and name, the space it is in, and what feeds it, each feed a link to
its page. Its make, model, and serial number show beside it, where the model
has them.

Under that, every point of the piece, from all its sources, shows with its
value now:

- Values are read about every 10 seconds while the page is open. A value
  flashes briefly when it changes.
- A point in fault shows "Fault"; hover over it for its error code. A point
  with no value shows "-".
- If a source can't be read, its values dim and keep what they last showed
  until it can.

Last, charts show the trends of the piece's number points, one chart per
unit so each has one axis, the unit with the most points first: at most 3
charts, of 4 points each. A bar above them picks their range: Today,
Yesterday, Week, or Month, the last 7 or 30 days. It sticks to the top as
the page scrolls, and the range picked carries over to the next piece you
open, for the browser tab's session.

## Missing equipment

When a piece is missing from a system, or in the wrong place, the model is
usually why:

- **A piece shows under its type, not in a system**: nothing in the project
  feeds it, and it feeds nothing. Give it, or what it feeds, a fed by list.
- **A piece is in the wrong system**: it is fed by more than one, and the
  wrong one is first in its fed by list.
- **A piece's kind is Other**: its type is in no kind or service. Check its
  type in Novant.
- **A piece has no points or charts**: it has no sources, or its sources'
  maps have no points. Charts show number points only.
