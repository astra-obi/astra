---
title: Comfort
description: How Comfort judges each room, and scores a building.
---

Comfort shows how each room is for the people in it: its temperature
against its setpoints, and its air, read live from the equipment that
serves it. Each building, floor, and room has a page of its own. The
sidebar lists them, as the model nests them, leaving out any space with no
rooms.

Comfort opens on the space at the top of the sidebar, most often the
building. If the sidebar has more than one space at the top, Comfort opens
on every room in the project instead.

Everything Comfort shows comes from the project's model in Novant: its
spaces, its equipment, and the points of that equipment. Comfort changes
nothing in the building.

## Summary

At the top of each building's or floor's page, and of the page of every room
in the project, four boxes sum up the rooms. Click a box for its details.

| Box                 | Shows                                                |
| ------------------- | ---------------------------------------------------- |
| Comfort today       | The comfort score today so far, against the week     |
| Last 7 days         | The comfort score of each of the last 7 days         |
| Rooms now           | How many rooms are in range now, and the worst ones  |
| Equipment reporting | How much of the rooms' equipment is reporting now    |

The two scores are worked out from trends, so they fill in a moment after
the page opens; the other two are read live. Equipment is reporting when
its last read had a good value for a point Comfort shows.

## Rooms

A room is a space with no spaces inside it, served by equipment. A space is
served by the equipment in its fed by list; or, if it has none, by the
equipment feeding the zones the space is in. A space with equipment only
located in it, such as a mechanical room, is not a room here.

A room's floor is the space it is in. On a floor's or building's page,
Comfort shows the rooms inside it, at any depth.

## Points

Comfort reads these points of the equipment serving a room, each from the
first of that equipment that has one:

| Reading     | Point types, best first                            |
| ----------- | -------------------------------------------------- |
| Temperature | `zone_air_temp_sensor`                             |
| Setpoints   | `zone_air_temp_setpoint`                           |
| Humidity    | `zone_air_humidity_sensor`, `air_humidity_sensor`  |
| CO₂         | `zone_co2_sensor`, `co2_sensor`                    |
| Occupancy   | `zone_occ_sensor`, `occ_sensor`, `occ_mode_sensor` |

A room's setpoints come from the same equipment as its temperature, so
the two always agree. Where equipment has more than one temperature, the
one marked `effective`, which the controller uses, wins. A point in fault,
or with no value, counts as no reading.

Comfort reads every room's points about every 10 seconds while a page is
open. If a room's equipment cannot be read, its tile dims and keeps its
last reading until it can.

## In range

A room's range comes from its setpoints, using the point props that say
what each one is for:

- **Effective heating and cooling setpoints**: the range runs from the
  heating setpoint up to the cooling one. These are the setpoints in
  control now, so the range follows the building: tight while occupied,
  wide while set back. With only a heating setpoint, as for a cabinet
  heater, a room can be too cold but never too warm; with only a cooling
  one, the other way round.
- **One effective setpoint**: the range is a band either side of it: 2° in
  Fahrenheit, 1° in Celsius.
- **No effective setpoint**: every setpoint counts but those marked for
  when the room is unoccupied, and the range runs from the lowest to the
  highest; with only one, the same band either side.

A room is too warm or too cold only once its temperature is past its range
by more than 1 °F, or 0.5 °C: about as close as its controls hold it to a
setpoint. A room held at its heating setpoint, a few hundredths under it,
is in range. How far out a room is still counts from the setpoint.

A room with no temperature, or no setpoint, has no range, and shows as
unknown.

Each floor's rooms show as tiles, colored like a heatmap: a room in range
is neutral, and one out of range is tinted warm or cold, deeper the
further it is from its setpoint: up to 2 °F (1 °C), up to 3 °F (1.5 °C),
and past that. A tile with no reading has a dashed edge, and a dot marks a
room whose air is out of range. Click a tile for the room's readings, what
serves it, and a link to its page.

## Needs attention

A room needs attention when something about it is outside its target:

| Issue     | When                               |
| --------- | ---------------------------------- |
| Too warm  | Its temperature is above its range |
| Too cold  | Its temperature is below its range |
| CO₂       | Its CO₂ is above 1,000 ppm         |
| Too dry   | Its humidity is below 30%          |
| Too humid | Its humidity is above 60%          |

The list shows the worst first. Occupied rooms, and rooms not known to be
empty, come before empty ones; then rooms are ranked by how far out their
worst issue is, where a degree out of range is as bad as 100 ppm of CO₂
over, or 5% of humidity. The worst 5 show at first; "Show more" shows the
rest.

## Room page

Each room's page says whether the room is in range, what serves it, and what
its points read now. Charts below show the trends of its temperature with its
setpoints, its humidity, and its CO₂, for those it has. A bar above them picks
their range: Today, Yesterday, Week, or Month, the last 7 or 30 days. The
range picked carries over to the next room you open, for the browser tab's
session.

## Comfort score

The comfort score is the share of occupied time that rooms spent in range,
as a percent. Comfort works it out from each room's trends, at 15 minutes:

- A 15-minute sample counts when the room is occupied: by its occupancy
  point, if it has one; if not, on weekdays from 7 am to 6 pm. The same
  hours are used when the occupancy point has no value, or a value that
  is none of its states.
- A sample that counts is in range when the temperature is within the
  room's range at that time.
- A sample with no temperature, or no setpoint, does not count. A room
  with neither point is left out.

The score is the samples in range over the samples counted, across every
room. Each counted sample weighs the same, so a room occupied longer counts
for more, and every room counts the same however large it is.

Comfort shows a score for today so far, and for each of the last 7 days,
with their average. Days run midnight to midnight in the project's time
zone. A floor's score counts only its own rooms.

Trends reach Novant about once an hour, so today's score is up to an hour
behind the live tiles, and Comfort works it out again about once an hour.
Past days are worked out again about once a day, to pick up data that
arrives late.

## Defaults

Where the model doesn't say, Comfort uses these defaults. They can't be
changed yet.

| Default        | Value                                    |
| -------------- | ---------------------------------------- |
| Band           | 2 °F, or 1 °C, either side of a setpoint |
| Tolerance      | 1 °F, or 0.5 °C, past a room's range     |
| Occupied hours | Weekdays, 7 am to 6 pm                   |
| CO₂            | At most 1,000 ppm                        |
| Humidity       | 30% to 60%                               |

## Missing rooms

When a room is missing, or shows no reading, the model is usually why:

- **A room is missing**: no equipment serves it. Give the space a fed by
  list, or put it in a zone the equipment feeds.
- **A room has no temperature**: none of the equipment serving it has a
  point of type `zone_air_temp_sensor`. Check the point types of its
  source maps.
- **A room shows as unknown**: it has a temperature, but no setpoint of
  type `zone_air_temp_setpoint`.
- **A room's range is too wide**: its setpoints have no props saying which
  is in control, or which is for heating, cooling, or unoccupied times.
  Set `modifier`, `mode`, and `schedule` on them; see
  {@link guides/use/comfort#in-range}.
