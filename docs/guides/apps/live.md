---
title: Live values and charts
description: Show live values, trends in charts, and drawings of equipment.
---

A page shows a point's data in two ways: its value now, kept up to date
with `cx.watchVals()`, and its values over time, as trends in a `Chart`.
Astra can also draw a piece of equipment for you, as a schematic with live
values. All of them stop on their own when the page leaves the screen, so
there is nothing to clean up.

## Live values

`cx.watchVals()` watches one source. It calls a function with the values of
the source's points now, and again each time Astra reads them, every 10
seconds, until the page leaves. Give `pointTypes` to read only the points
the page shows.

Refine's bin page can show each piece of equipment's zone temperature, kept
live:

```ts title="src/client/pages/type-page.ts"
import type { Point, PointVal } from "@astra-obi/shared/model";

override render(): HTMLElement {
  const proj = this.cx.proj();
  const rows = this.#assets.map((a) => {
    const temp = html`<td>-</td>`;
    for (const sourceId of a.sourceIds) {
      this.cx.watchVals(sourceId, (vals) => {
        for (const v of vals) {
          const point = proj.points(sourceId).find((p) => p.id === v.id);
          temp.textContent = showVal(v, point);
        }
      }, { pointTypes: ["zone_air_temp_sensor"] });
    }
    return html`<tr><td>${a.name}</td>${temp}</tr>`;
  });
  return html`
    <div>
      <h1>${this.#typeName}</h1>
      <table>${rows}</table>
    </div>`;
}
```

Each value has the point's `id`, its `val`, and the `status` of the read:

| `val`    | `status`  | Means                                       |
| -------- | --------- | ------------------------------------------- |
| A number | `ok`      | The point's value                           |
| `"na"`   | `fault`   | The point could not be read: it is in fault |
| `null`   | `unknown` | No value yet                                |

Every value is a number, whatever the point's `kind`. A `bool` or `enum`
point's number is one of its states, which `enumStates` names:

```ts
/** Return a point's value as text, with its unit or its state's name. */
function showVal(v: PointVal, point: Point | undefined): string {
  if (typeof v.val !== "number") {
    return "-";
  }
  const state = point?.enumStates?.find((s) => s.val === v.val);
  if (state !== undefined) {
    return state.name;
  }
  return point?.unit === undefined ? String(v.val) : `${v.val} ${point.unit}`;
}
```

Watch each source the page needs: Astra reads every source a page watches
with the same `pointTypes` together, in one request. Watching a source
twice, such as for two parts of a page, reads it no more often: both share
its values. Values read in the last minute, by any page, show
at once, while Astra reads them again, so a page shown again needs no wait.

If a read fails, Astra tries again at the next one, and calls `onFail`, if
given, each time, so the page can show its values as stale:

```ts
this.cx.watchVals(sourceId, (vals) => show(vals), {
  pointTypes: ["zone_air_temp_sensor"],
  onFail: () => temp.classList.add("is-stale"),
});
```

Astra's live indicator, at the bottom right, says when values were last
read, and whether they are failing.

## Charts

A `Chart` draws points' trends over a time range. `cx.trends()` reads them,
one series per point, and the chart asks it for the range it shows:

```ts title="src/client/pages/type-page.ts"
import { Chart } from "@astra-obi/client/chart";

const proj = this.cx.proj();

// each piece of equipment's zone temperature, at most 8
const temps = this.#assets.flatMap((a) => {
  const point = a.sourceIds.flatMap((id) => proj.points(id))
    .find((p) => p.type === "zone_air_temp_sensor");
  return point === undefined ? [] : [{ asset: a, point }];
}).slice(0, 8);

const chart = new Chart({
  sources: [this.cx.trends(temps.map((t) => t.point.id))],
  range: "week",
  tz: proj.meta.tz,
  label: "Zone temperatures",
  series: Object.fromEntries(temps.map((t) => [t.point.id, { label: t.asset.name }])),
});
```

Then put `chart.elem` in the page. The chart fills the width it is given,
and is 240 pixels tall, or what `--astra-chart-height` sets. Pointing at it,
or the arrow keys, show every series' value at that time.

A chart has one value axis, so put points of one unit in each chart, and at
most 8 series: each takes the next of Astra's chart colors. A series is
labeled with its point's name, which is often the same on every piece of
equipment, such as "Zone Temp", so label each one, as above.

### Ranges

`range` is the time the chart shows, by day, in the time zone `tz`, which
is usually the project's:

| `range`     | Shows                           |
| ----------- | ------------------------------- |
| `today`     | Today, from midnight            |
| `yesterday` | Yesterday, midnight to midnight |
| `week`      | The last 7 days, with today     |
| `month`     | The last 30 days, with today    |
| `year`      | The last 365 days, with today   |

Or give a `{ start, end }` of your own, in epoch milliseconds. `setRange()`
shows another range, such as from buttons:

```ts
const picker = html`
  <div>
    ${(["today", "week", "month"] as const).map((r) => {
      const button = html`<button type="button">${r}</button>`;
      button.addEventListener("click", () => chart.setRange(r));
      return button;
    })}
  </div>`;
```

While the range includes now, the chart reads its trends again every
minute, until it leaves the page.

### Series

`series` sets options for each series, by its id, which is its point's id
for trends:

| Option  | What                                                           |
| ------- | -------------------------------------------------------------- |
| `label` | Its label, in place of its point's name                        |
| `color` | Any CSS color, such as `var(--astra-chart-3)`                  |
| `plot`  | `line`, `step`, or `area`: `step` for `bool` and `enum` points |

`bands` shades the area between two series, such as a heating and a
cooling setpoint, under their lines:

```ts
bands: [{ from: "s.3.14", to: "s.3.15" }],
```

`cx.trends()` picks how far apart samples are for the range, and how to roll
them up. Give `interval`, such as `15min` or `1hr`, and `aggregate`, such as
`mean`, `max`, or `sum`, to choose (see {@link TrendOpts}):

```ts
const usage = this.cx.trends(["s.7.2"], { interval: "1day", aggregate: "sum" });
```

### Series of your own

A chart can draw series from anywhere: whatever has a `read()` that returns
them for a range. One from the app's own server route:

```ts
import type { Series, SeriesSource } from "@astra-obi/client/series";

const scores: SeriesSource = {
  read: (range, signal) =>
    this.cx.fetchJson<Series[]>(`/scores?start=${range.start}&end=${range.end}`, { signal }),
};
```

A series has an `id`, a `label`, a `unit` if it has one, and its times, in
`ts`, in epoch milliseconds, with a value for each in `vals`, `null` for
none.

## Schematics

`schematic()` draws a piece of equipment from its points, and keeps the
values live. It returns an element to put in the page:

```ts title="src/client/pages/type-page.ts"
import { schematic } from "@astra-obi/client/schematic";

const drawings = this.#assets.map((a) => schematic(this.cx, a, {
  href: (feed) => this.cx.pageUrl(feed.type),
}));
```

The drawing links to what feeds the equipment. `href` returns the URL for
each link, here the bin of the feed's type. Without it, the drawing only
names what feeds it.

`systemSchematic()` draws one of the project's systems, as set up in Novant:

```ts
import { systemSchematic } from "@astra-obi/client/schematic";

const system = this.cx.proj().system("sys.6");   // Hot Water
const drawing = system && systemSchematic(this.cx, system);
```

For a system of water it draws the whole loop, and for outside air, each fan
and heat wheel on the way to the air handlers. For any other system of air it
draws the AHU, or whatever else the rest hangs under. It returns `null` if
there is nothing to draw, as for lighting. If your app has a page for systems,
give `systemHref` too, for the links to them.

A project has only the systems set up for it, and a drawing's links to water
come from those. In a project with none, the equipment is drawn without them.

A drawing is laid out by general rules from the model, so it shows how the
equipment works, not exactly how it was built.

## Next

- {@link guides/apps/agents}
