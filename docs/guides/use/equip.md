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
equipment, what feeds what, and the points of each piece's sources.
Equipment changes nothing in the building.

## Home

The home page counts the project's equipment, with how many kinds and
systems it makes, over a bar of its mix by kind.

Under it, a tile for each kind counts its pieces, the kind with the most
first. Click a tile to see that kind's equipment by type, each a link to its
page.

Last comes a list of the systems. Outside air is first, then each piece with
others under it in the sidebar, such as an AHU with its VAVs, then the water
loops. Each links to its page, and shows a chip for each kind of equipment in
it and how many pieces it has. Outside air and water loops also say how many
pieces they serve.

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

The sidebar groups equipment by what it carries, as the model's fed by lists
say. Nothing else needs to be set up. Click a group's name for its page, or
its arrow to see what is in it. Each group, and each piece with others under
it, shows how many it holds.

- Air holds the outside air, then any return air equipment, such as a return
  fan, then each air handler, such as an AHU, RTU, or heat pump, with what it
  feeds under it. Each piece sits under what feeds it air, so a VAV fed by an
  AHU and by the pump serving its reheat shows under its AHU.
- Outside Air, first in Air, is the fans and heat wheels that bring outside
  air to the air handlers, in the order the air goes through them.
- A duct with no points, such as a return main, isn't listed, as it is
  nothing to service. The model has it only to say where air goes, and the
  drawings use it for that.
- Each water loop, such as Hot Water, holds what makes its water, its pumps,
  then what only it serves, such as unit heaters. If two loops carry the same
  water, each is named for its first piece too: Hot Water (B-1).
- Exhaust holds the exhaust fans, as the model's air stream for a fan
  says, and kitchen and fume hoods, each with what it feeds under it. A
  relief fan, which balances the outside air, is in Outside Air instead.
- The rest is grouped by its kind, from the table above: Sensors, Meters,
  Controls, Electrical, Lighting, Fire, and Security. Other holds anything
  left, such as a supply fan that feeds nothing.

Equipment is listed by name, as people read it: VAV-2 before VAV-10.

## Equipment page

Each piece's page starts with a breadcrumb of the system above it, then its
type and name. Beside them are the space it is in and its make, model, and
serial number, where the model has them. Click them for a list of everything
the model says about it, such as when it was installed and when its warranty
ends.

Under that is its schematic: a live drawing of the piece, with what feeds it
drawn where it joins, each a link to its page. Outside air and water loops
link to their own pages instead. The air coming into an air handler from
outside air shows the temperature it left the heat wheel at, if it says.
Past the end of its supply duct, a tile says how many things it serves, such
as its VAVs; click it for the list.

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

- A piece in a water loop or in outside air. A link above the list goes to its
  group's page, where the whole group is drawn.
- Sensors, meters, controls, and electrical, lighting, fire, and security
  equipment, which have nothing flowing through them to draw.

Two buttons under the drawing, or the list, show more:

- **Connections** lists what feeds the piece and what it feeds, each a link to
  its page.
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

## Plant page

Each water loop, or plant, has a page. It draws the loop: what makes its
water, then its pumps, each named above it with its load or speed, along the
supply to what the loop serves, and back along the return. The water flows
while a pump runs, and each piece is a link to its page.

Two buttons under the drawing show more: Equipment lists what is in the loop,
and Serves lists what it serves. Charts below show the trends of what makes
its water and of its pumps, each line named for its piece.

## Outside Air page

Outside Air has a page too. It draws the air's way in, as what feeds what
says: past the outdoor temperature, through each piece in turn, such as a heat
wheel and the outside air fan that pulls air through it, then a branch to each
air handler it serves, named with how open its outside damper is. With more
than four, a tile says how many instead; click it for the list.

A heat wheel spans two ducts. Above the outside air, the building's air comes
in from the right, through the wheel's other side and out past what pulls it,
such as a relief fan. Each stream's temperature is shown before and after the
wheel, so you can see the heat it passes from one to the other. The air flows
while its fan runs, and each piece is a link to its page.

Under the drawing are the same two buttons as on a plant's page, Equipment and
Serves. Charts below show the trends of its pieces, each line named for its
piece.

## Group page

Every other group, such as Air, Exhaust, or Sensors, has a page
with a card for each piece in it. A card shows the piece's type, how many it
feeds, and its first few values now, the ones its drawing would show. A dot
beside its name says whether it is running: filled while it runs, hollow while
off, red in fault, dashed while unknown, and amber while its source can't be
read. Click a card for the piece's page. A group inside the group, such as
Outside Air in Air, gets a card naming what is in it.

## Missing equipment

When a piece is missing from a system, or in the wrong place, the model is
usually why:

- **A piece shows under Other or its kind, not in a system**: nothing in the
  project feeds it, or only water does. Give it a fed by list that names what
  feeds it air.
- **A piece is in the wrong system**: more than one piece feeds it air, and
  the wrong one is first in its fed by list.
- **A fan is in the wrong group**: its air stream in the model is missing or
  wrong. Set it to exhaust, relief, or return, as the fan is used.
- **A piece's kind is Other**: its type is in no kind or service. Check its
  type in Novant.
- **A piece has no points or charts**: it has no sources, or its sources'
  maps have no points. Charts show number points only.
