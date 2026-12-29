---
title: Trends
description: How Trends charts the history of any points in a building.
---

Trends charts the history of any points in the project, side by side over
the same time. Check points in the sidebar, and the page charts them.

Everything Trends shows comes from the project's model and trends in Novant:
its equipment, its systems, and the points of each piece's sources.
Trends changes nothing in the building.

## Picking points

The sidebar lists the project's equipment by system, then the rest by kind,
in the same places as the sidebar in {@link guides/use/equip}.

Open a piece to see its points, from all its sources, then the equipment
under it. Check a point to chart it; uncheck it to take it off. A piece in two
systems is in both, and checking a point in one checks it in the other.

- At most 50 points can be checked at once. Past that, a point won't check
  until you uncheck another.
- The points checked, and what is open in the sidebar, are kept for the
  browser tab's session, by project, so they survive a switch to another
  app and back, or a reload.

## Charts

Points that share a unit share a chart, so each chart has one axis: a chart
of temperatures, another of percents. On/off points share a chart of their
own, drawn as steps, as do points with named states. A chart holds at most
8 points; more of one unit carry on in the next chart. Charts are in the
order their first point was checked.

Each point is named by its equipment and its own name: "AHU-1 · Supply Air
Temp". Hover over a chart to see every point's value at that time.

A bar above the charts picks their range: Today, Yesterday, Week, or Month,
the last 7 or 30 days. It sticks to the top as the page scrolls, and the
range picked is kept for the browser tab's session. Beside it, a count of
the points checked, and Clear, which unchecks them all.

## Missing points

When a point you want isn't in the sidebar, the model is usually why:

- **A piece has no points**: it has no sources, or its sources' maps have
  no points.
- **A point isn't under any equipment**: its source has no equipment. Only
  points of a source on a piece of equipment are listed.
- **A piece is in the wrong place**: it is in the wrong system in Novant, or
  in none. {@link guides/use/equip} says how to fix it.
