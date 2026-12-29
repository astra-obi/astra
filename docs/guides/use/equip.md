---
title: Equipment
description: How Equipment sorts a building's equipment by system and kind.
---

Equipment shows every piece of equipment in the project: what kind it is,
which system it belongs to, and what its points read now and over time. Its
home page is an overview of all of it. Each piece has a page of its own, and
so does each group in the sidebar, which lists the equipment by system, then
the rest by kind.

Everything Equipment shows comes from the project's model in Novant: its
equipment, its systems, what feeds what, and the points of each piece's
sources.
Equipment changes nothing in the building.

## Home

The home page counts the project's equipment, its kinds, and its systems, over
a bar of its mix by kind.

Under it, a tile for each kind counts its pieces, the kind with the most
first. Click a tile to see that kind's equipment by type, each a link to its
page.

Last comes a list of the systems, each a link to its page: outside air, then
the other systems of air, then the rest, such as hot water. Under its name is
its main piece, such as its AHU, or how many pieces it serves. Then it shows a
chip for each kind of equipment in it, and how many pieces it has.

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

A system is a group of equipment that works together, such as a hot water
plant, or an AHU and its VAVs. The sidebar lists the equipment by system, as
the systems are set up in Novant. Click a group's name for its page, or its
arrow to see what is in it. Each group, and each piece with others under it,
shows how many it holds.

- Air holds the systems of air. One with a main piece, such as an AHU, RTU, or
  heat pump, shows as that piece, with the rest of the system under it. Any
  other is a group by the system's name.
- Outside Air is first in Air. It is the fans and heat wheels that bring
  outside air to the air handlers, in the order the air goes through them.
  Exhaust is last.
- Every other system, such as Hot Water, is a group of its own. One of water
  holds what makes its water, then its pumps, then the rest, such as unit
  heaters.
- A piece in two systems, such as a heat exchanger that hot water feeds and
  that warms a heat pump loop, is in both.
- What is in no system is grouped by its kind, from the table above, such as
  Sensors or Meters. Anything of the kind Air goes in Air, after the systems.
  Each piece sits under the first of its kind that feeds it, such as a
  submeter under its meter.
- A duct with no points, such as a return main, isn't listed, as it is
  nothing to service. The model has it only to say where air goes, and the
  drawings use it for that.

Equipment is listed by name, as people read it: VAV-2 before VAV-10.

## Equipment page

Each piece's page starts with a breadcrumb of the system above it, then its
type and name. Beside them are the space it is in and its make, model, and
serial number, where the model has them. Click them for a list of everything
the model says about it, such as when it was installed and when its warranty
ends.

Under that is its schematic: a live drawing of the piece, with what feeds it
drawn where it joins, each a link to its page, such as its AHU or the Hot
Water system. The air coming into an air handler from outside air shows the
temperature it left the heat wheel at, if it says. Past the end of its supply
duct, a tile says how many things it serves, such as its VAVs; click it for
the list.

A return main is a duct whose air stream in the model is return, which
brings the building's air back to the air handlers and heat wheels it feeds.
If an air handler fed by one has no exhaust damper, what it doesn't take goes
on along the main, so the left end of its return duct is a link to what else
the main feeds, such as the heat wheel in Outside Air. Ducts themselves are
never drawn.

VAVs, CAVs, AHUs, RTUs, DOAS, and makeup air units have a drawing of their
own layout. Any other piece, such as an exhaust fan, gets a simple one: the
piece, with its main readings in a row beside it.

Some pieces show a list of their main points instead of a drawing:

- A piece in a system of water or in outside air, as the system's page draws
  it with the rest.
- Sensors, meters, controls, and electrical, lighting, fire, and security
  equipment, which have nothing flowing through them to draw.

A link above the drawing, or the list, goes to the page of the system the
piece is part of, or to each if it is in two, as a heat exchanger between two
loops is. A system with a main piece, such as an AHU, has no page but that
piece's.

Two buttons under it show more:

- **Connections** lists the systems and equipment that feed the piece, and the
  equipment it feeds, each a link to its page.
- **Points** lists every point of the piece, each with its value now.

Values stay current:

- Values are read about every 10 seconds while the page is open. A value
  flashes briefly when it changes.
- A point in fault shows "Fault"; hover over it for its error code. A point
  with no value shows "-".
- If a source can't be read, its values dim and keep what they last showed
  until it can.
- Temperatures show in °F or °C, whichever is used where the project is, even
  if the equipment publishes them in the other.

Last, charts show the trends of the piece's main points, those that are
numbers. Points that share a unit share a chart, so each chart has one axis.
A chart holds at most 4 points, and more of the same unit carry on in the
next. A page has at most 6 charts. A picker on the first chart sets the range
of them all: Today, Yesterday, Week, or Month, the last 7 or 30 days. The
range picked carries over to the next page you open, for the browser tab's
session.

## System page

Each system with no main piece has a page. It starts with a drawing of the
whole system, where each piece is a link to its page. Buttons under the
drawing show more: Equipment lists what is in the system, Serves lists what it
feeds, and Fed by lists the systems that feed it, if any do. Charts below show
the trends of its pieces, each line named for its piece.

### Water

The drawing of a system of water is its loop: what makes its water, then its
pumps, each named above it with its load or speed, along the supply to what
the loop serves, and back along the return. The water flows while a pump runs.

### Outside air

The drawing of outside air is its way in, as what feeds what says: past the
outdoor temperature, through each piece in turn, such as a heat wheel and the
outside air fan that pulls air through it, then a branch to each air handler
it serves, named with how open its outside damper is. With more than four, a
tile says how many instead; click it for the list.

A heat wheel spans two ducts. Above the outside air, the building's air comes
in from the right, through the wheel's other side and out past what pulls it,
such as a relief fan. Each stream's temperature is shown before and after the
wheel, so you can see the heat it passes from one to the other. The air flows
while its fan runs.

### Other systems

A system of any other sort, such as exhaust or lighting, has no drawing. Its
page has a card for each piece instead, as a group's does.

## Group page

A group that isn't a system, such as Air or Sensors, has a page with a card
for each piece in it. A card shows the piece's type, how many it feeds, and
its first few values now, the ones its drawing would show. A dot beside its
name says whether it is running: filled while it runs, hollow while off, red
in fault, dashed while unknown, and amber while its source can't be read.
Click a card for the piece's page. A system inside the group, such as Outside
Air in Air, gets a card naming what is in it.

## Missing equipment

When a piece is missing from a system, or in the wrong place, the model is
usually why:

- **A piece is under its kind, not in a system**: it is in no system in
  Novant. Add it to one.
- **There are no systems at all**: none are set up in Novant. Until they are,
  everything is grouped by kind, and drawings don't show what water feeds a
  piece.
- **A piece is in the wrong place in its system**: its fed by list in Novant
  is missing what feeds it, or names the wrong piece first.
- **Outside air or exhaust is listed or drawn as any other system of air**:
  the system's air stream in Novant is missing. Set it to outside or exhaust.
- **A drawing doesn't show its hot or chilled water**: the piece isn't fed by
  the system in Novant. Add the system to its fed by list.
- **A piece's kind is Other**: its type is in no kind or service. Check its
  type in Novant.
- **A piece has no points or charts**: it has no sources, or its sources' maps
  have no points. Charts show number points only.