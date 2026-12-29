// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { ianaTz } from "@astra-obi/shared/tz";
import {
  areaPath, bandPath, formatVal, linePath, nearestIndex, presetRange, type ScalePreset, type TimeTick, timeTicks,
  valScale,
} from "./chart-scale.ts";
import { html } from "./dom.ts";
import type { Series, SeriesSource, TimeRange } from "./series.ts";
import { dayOf } from "./time.ts";

//////////////////////////////////////////////////////////////////////////
// Chart
//////////////////////////////////////////////////////////////////////////

/**
 * A time series chart. Give it one or more series sources and
 * a time range, then add its `elem` to the page:
 *
 *     const temps = new Chart({
 *       sources: [cx.trends(["s.3.12", "s.3.14"])],
 *       range: "today",
 *       tz: cx.proj().meta.tz,
 *       series: { "s.3.12": { label: "Supply", plot: "area" } },
 *     });
 *     this.elem.append(temps.elem);
 *
 * The chart fills the width of its container; set its height
 * with `--astra-chart-height` (240px by default). Hovering, or
 * the arrow keys, show every series' value at that time.
 *
 * A band shades the area between two series, such as a
 * heating and a cooling setpoint, under the lines; see
 * `ChartOpts.bands`.
 *
 * Series are colored in order from `--astra-chart-1` through
 * `--astra-chart-8`, which a theme can override. A chart shows
 * at most 8 series, all on one value axis, so series of
 * different units belong in separate charts.
 *
 * While the range includes now, the chart reads its sources
 * again every minute, until it is removed from the page.
 */
export class Chart {

//////////////////////////////////////////////////////////////////////////
// Construction
//////////////////////////////////////////////////////////////////////////

  /** Make a chart, and start reading its sources. */
  constructor(opts: ChartOpts) {
    this.#opts = opts;
    this.#range = opts.range;
    const tz = ianaTz(opts.tz);
    this.#tz = tz;
    this.#timeFmt = new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: "numeric", minute: "2-digit" });
    this.#dateFmt = new Intl.DateTimeFormat(undefined, { timeZone: tz, month: "short", day: "numeric" });
    this.#monthFmt = new Intl.DateTimeFormat(undefined, { timeZone: tz, month: "short" });
    this.#yearFmt = new Intl.DateTimeFormat(undefined, { timeZone: tz, month: "short", year: "numeric" });
    this.#tipFmt = new Intl.DateTimeFormat(undefined, {
      timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    });

    this.#svg = svg("svg", { class: "astra-chart-svg", role: "img", tabindex: 0 });
    this.#legend = html`<div class="astra-chart-legend" hidden></div>`;
    this.#legend.style.paddingLeft = `${MIN_LEFT}px`;
    this.#tip = html`<div class="astra-chart-tip" hidden></div>`;
    this.#msg = html`<div class="astra-chart-msg" hidden></div>`;
    this.#plot = html`<div class="astra-chart-plot">${this.#svg}${this.#tip}${this.#msg}</div>`;
    this.elem = html`<figure class="astra-chart">${this.#legend}${this.#plot}</figure>`;
    if (opts.label !== undefined) {
      this.elem.setAttribute("aria-label", opts.label);
    }

    new ResizeObserver(() => this.#render()).observe(this.#plot);
    this.#svg.addEventListener("pointermove", (e) => this.#onPointer(e));
    this.#svg.addEventListener("pointerleave", () => this.#hideTip());
    this.#svg.addEventListener("keydown", (e) => this.#onKey(e));
    this.#svg.addEventListener("focus", () => this.#hoverIndex(this.#data?.ts.length ? this.#data.ts.length - 1 : -1));
    this.#svg.addEventListener("blur", () => this.#hideTip());
    void this.#read();
  }

//////////////////////////////////////////////////////////////////////////
// Public
//////////////////////////////////////////////////////////////////////////

  /** Root element to add to the page. */
  readonly elem: HTMLElement;

  /** Time range shown. */
  get range(): TimeRange | RangePreset {
    return this.#range;
  }

  /** Show time range `range`, reading the sources again. */
  setRange(range: TimeRange | RangePreset): void {
    this.#range = range;
    void this.#read();
  }

  /** Read the sources again, keeping the current chart shown. */
  refresh(): void {
    void this.#read();
  }

//////////////////////////////////////////////////////////////////////////
// Reading
//////////////////////////////////////////////////////////////////////////

  /** Read every source, then draw them. */
  async #read(): Promise<void> {
    clearTimeout(this.#timer);
    this.#abort?.abort();
    const abort = new AbortController();
    this.#abort = abort;
    const range = typeof this.#range === "string"
      ? presetRange(this.#range, this.#tz, Date.now())
      : this.#range;
    this.elem.classList.add("is-loading");
    try {
      const lists = await Promise.all(this.#opts.sources.map((s) => s.read(range, abort.signal)));
      if (abort.signal.aborted) return;
      let series = lists.flat();
      if (series.length > MAX_SERIES) {
        console.warn(`astra: chart shows only ${MAX_SERIES} of ${series.length} series`);
        series = series.slice(0, MAX_SERIES);
      }
      this.#data = { range, series, ts: unionTs(series, range) };
      this.#failed = false;
    } catch (err) {
      if (abort.signal.aborted) return;
      console.error("astra: chart read failed", err);
      this.#failed = true;
    }
    this.elem.classList.remove("is-loading");
    this.#renderLegend();
    this.#render();
    if (range.end > Date.now()) {
      this.#timer = setTimeout(() => {
        if (this.elem.isConnected) void this.#read();
      }, REFRESH);
    }
  }

//////////////////////////////////////////////////////////////////////////
// Rendering
//////////////////////////////////////////////////////////////////////////

  /** Draw the legend, naming every series. */
  #renderLegend(): void {
    const series = this.#data?.series ?? [];
    this.#legend.hidden = series.length === 0;
    this.#legend.replaceChildren(...series.map((s, i) => html`
      <span class="astra-chart-legend-item">
        ${key(this.#color(s, i), this.#plotOf(s) === "area")}
        ${this.#label(s)}
      </span>`));
  }

  /** Draw the plot to fit its container. */
  #render(): void {
    const w = this.#plot.clientWidth;
    const h = this.#plot.clientHeight;
    this.#svg.replaceChildren();
    this.#hideTip();
    this.#layout = undefined;
    const data = this.#data;
    const vals = data?.series.flatMap((s) => valsIn(s, data.range)) ?? [];
    this.#showMsg(
      this.#failed ? "Could not load data"
      : data !== undefined && vals.length === 0 ? "No data for this time range"
      : undefined);
    if (data === undefined || vals.length === 0 || w <= 0 || h <= 0) {
      return;
    }

    // scales
    const { range, series } = data;
    const units = new Set(series.map((s) => s.unit ?? ""));
    const unit = units.size === 1 ? [...units][0] : "";
    const top = 8;
    const bottom = 24;
    const vs = valScale(Math.min(...vals), Math.max(...vals), Math.max(2, Math.floor((h - top - bottom) / 48)));
    const tickText = vs.ticks.map((v) => formatVal(v, unit));

    // a fixed value gutter lines up the time axis of charts
    // stacked on a page; it only grows for wider labels
    const left = Math.max(MIN_LEFT, Math.max(...tickText.map((t) => t.length)) * 7 + 12);
    const right = 12;
    const pw = Math.max(1, w - left - right);
    const ph = Math.max(1, h - top - bottom);
    const x = (t: number) => left + ((t - range.start) / (range.end - range.start)) * pw;
    const y = (v: number) => top + (1 - (v - vs.min) / (vs.max - vs.min)) * ph;
    this.#layout = { x, y, left, pw, w, range };
    this.#legend.style.paddingLeft = `${left}px`;

    // frame: stripes, grid, value labels, and baseline
    const clip = `astra-chart-clip-${++clipIds}`;
    const defs = svg("defs", {});
    defs.append(svg("clipPath", { id: clip }, [svg("rect", { x: left, y: top - 4, width: pw, height: ph + 8 })]));
    this.#svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    this.#svg.setAttribute("aria-label", this.#opts.label ?? series.map((s) => this.#label(s)).join(", "));
    this.#svg.append(defs);
    const ticks = timeTicks(range, this.#tz, Math.max(2, Math.floor(pw / 80)));
    const edges = [range.start, ...ticks.map((t) => t.t).filter((t) => t > range.start && t < range.end), range.end];
    for (let i = 0; i < edges.length - 1; i += 2) {
      const x1 = x(edges[i]);
      this.#svg.append(svg("rect", { class: "astra-chart-stripe", x: x1, y: top, width: x(edges[i + 1]) - x1, height: ph }));
    }
    vs.ticks.forEach((v, i) => {
      const ty = y(v);
      if (i > 0) this.#svg.append(svg("line", { class: "astra-chart-grid", x1: left, x2: left + pw, y1: ty, y2: ty }));
      this.#svg.append(text(tickText[i], left - 8, ty, "end", "middle"));
    });
    this.#svg.append(svg("line", { class: "astra-chart-axis", x1: left, x2: left + pw, y1: top + ph, y2: top + ph }));

    // time labels
    for (const tick of ticks) {
      const tx = x(tick.t);
      const anchor = tx - left < 24 ? "start" : left + pw - tx < 24 ? "end" : "middle";
      const label = this.#tickFmt(tick, ticks[0]).format(tick.t);
      this.#svg.append(text(label, tx, h - 6, anchor, "auto"));
    }

    // bands, under the series
    const marks = svg("g", { "clip-path": `url(#${clip})` });
    for (const band of this.#opts.bands ?? []) {
      const from = series.find((s) => s.id === band.from);
      const to = series.find((s) => s.id === band.to);
      if (from !== undefined && to !== undefined) {
        const ts = unionTs([from, to], range);
        const ys = (s: Series) => heldVals(s, ts).map((v) => (v === null ? null : y(v)));
        marks.append(svg("path", { class: "astra-chart-band", d: bandPath(ts.map(x), ys(from), ys(to)) }));
      }
    }

    // series
    series.forEach((s, i) => {
      const color = this.#color(s, i);
      const plot = this.#plotOf(s);
      const xs = s.ts.map(x);
      const ys = s.vals.map((v) => (v === null ? null : y(v)));
      if (plot === "area") {
        marks.append(svg("path", { class: "astra-chart-area", d: areaPath(xs, ys, false, top + ph), style: `fill: ${color}` }));
      }
      marks.append(svg("path", { class: "astra-chart-line", d: linePath(xs, ys, plot === "step"), style: `stroke: ${color}` }));
    });
    this.#svg.append(marks);

    // hover layer: crosshair and a dot per series
    this.#cross = svg("g", { class: "astra-chart-cross", visibility: "hidden" });
    this.#cross.append(svg("line", { x1: 0, x2: 0, y1: top, y2: top + ph }));
    series.forEach((s, i) => {
      this.#cross?.append(svg("circle", { class: "astra-chart-dot", r: 4, style: `fill: ${this.#color(s, i)}` }));
    });
    this.#svg.append(this.#cross);
  }

  /**
   * Return the format of time tick `tick`: a time, a date, or a
   * month, with the year on January and on the `first` tick.
   */
  #tickFmt(tick: TimeTick, first: TimeTick): Intl.DateTimeFormat {
    if (tick.unit === "time") return this.#timeFmt;
    if (tick.unit === "day") return this.#dateFmt;
    const jan = dayOf(tick.t, this.#tz).slice(5, 7) === "01";
    return jan || tick === first ? this.#yearFmt : this.#monthFmt;
  }

  /** Show `msg` over the plot, or hide it if `undefined`. */
  #showMsg(msg: string | undefined): void {
    this.#msg.hidden = msg === undefined;
    this.#msg.textContent = msg ?? "";
  }

//////////////////////////////////////////////////////////////////////////
// Hover
//////////////////////////////////////////////////////////////////////////

  /** Show the values nearest the pointer. */
  #onPointer(e: PointerEvent): void {
    const data = this.#data;
    const layout = this.#layout;
    if (data === undefined || layout === undefined) return;
    const px = e.clientX - this.#svg.getBoundingClientRect().left;
    const t = layout.range.start + ((px - layout.left) / layout.pw) * (layout.range.end - layout.range.start);
    this.#hoverIndex(nearestIndex(data.ts, t));
  }

  /** Move the crosshair with the arrow keys. */
  #onKey(e: KeyboardEvent): void {
    const n = this.#data?.ts.length ?? 0;
    const i = this.#hovered;
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key];
    if (next === undefined || n === 0) return;
    e.preventDefault();
    this.#hoverIndex(Math.max(0, Math.min(n - 1, next)));
  }

  /** Show the crosshair and tooltip at time index `i`. */
  #hoverIndex(i: number): void {
    const data = this.#data;
    const layout = this.#layout;
    const cross = this.#cross;
    if (data === undefined || layout === undefined || cross === undefined || i < 0) {
      this.#hideTip();
      return;
    }
    this.#hovered = i;
    const t = data.ts[i];
    const cx = layout.x(t);
    cross.setAttribute("visibility", "visible");
    cross.firstElementChild?.setAttribute("transform", `translate(${cx},0)`);
    const dots = [...cross.querySelectorAll("circle")];
    const rows = data.series.map((s, k) => {
      const j = nearestIndex(s.ts, t);
      const v = j < 0 ? null : s.vals[j];
      const dot = dots[k];
      dot.setAttribute("visibility", v === null ? "hidden" : "visible");
      if (v !== null) {
        dot.setAttribute("cx", String(layout.x(s.ts[j])));
        dot.setAttribute("cy", String(layout.y(v)));
      }
      return html`
        <div class="astra-chart-tip-row">
          ${key(this.#color(s, k), false)}
          <strong>${formatVal(v, s.unit, s.point)}</strong>
          <span>${this.#label(s)}</span>
        </div>`;
    });
    this.#tip.replaceChildren(html`<div class="astra-chart-tip-time">${this.#tipFmt.format(t)}</div>`, ...rows);
    this.#tip.hidden = false;
    const tw = this.#tip.offsetWidth;
    this.#tip.style.left = `${cx + 12 + tw > layout.w ? cx - 12 - tw : cx + 12}px`;
  }

  /** Hide the crosshair and tooltip. */
  #hideTip(): void {
    this.#tip.hidden = true;
    this.#cross?.setAttribute("visibility", "hidden");
  }

//////////////////////////////////////////////////////////////////////////
// Series options
//////////////////////////////////////////////////////////////////////////

  /** Return the label of series `s`. */
  #label(s: Series): string {
    return this.#opts.series?.[s.id]?.label ?? s.label;
  }

  /** Return the color of series `s`, at index `i`. */
  #color(s: Series, i: number): string {
    return this.#opts.series?.[s.id]?.color ?? `var(--astra-chart-${i + 1})`;
  }

  /** Return how to plot series `s`; bool and enum as steps. */
  #plotOf(s: Series): SeriesPlot {
    return this.#opts.series?.[s.id]?.plot ?? (s.point !== undefined && s.point.kind !== "num" ? "step" : "line");
  }

//////////////////////////////////////////////////////////////////////////
// Fields
//////////////////////////////////////////////////////////////////////////

  readonly #opts: ChartOpts;
  readonly #tz: string;
  readonly #timeFmt: Intl.DateTimeFormat;
  readonly #dateFmt: Intl.DateTimeFormat;
  readonly #monthFmt: Intl.DateTimeFormat;
  readonly #yearFmt: Intl.DateTimeFormat;
  readonly #tipFmt: Intl.DateTimeFormat;
  readonly #svg: SVGSVGElement;
  readonly #legend: HTMLElement;
  readonly #plot: HTMLElement;
  readonly #tip: HTMLElement;
  readonly #msg: HTMLElement;
  #range: TimeRange | RangePreset;
  #data: ChartData | undefined;
  #failed = false;
  #layout: Layout | undefined;
  #cross: SVGGElement | undefined;
  #hovered = -1;
  #abort: AbortController | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
}

//////////////////////////////////////////////////////////////////////////
// ChartOpts
//////////////////////////////////////////////////////////////////////////

/** Options for a `Chart`. */
export interface ChartOpts {
  /** Where the chart reads its series from. */
  sources: readonly SeriesSource[];

  /** Time range to show, either fixed or named. */
  range: TimeRange | RangePreset;

  /**
   * Time zone for the time axis and named ranges: usually the
   * project's, `cx.proj().meta.tz`.
   */
  tz: string;

  /** Accessible name of the chart: "Zone temperatures". */
  label?: string;

  /** Options for each series, keyed by `Series.id`. */
  series?: Readonly<Record<string, SeriesOpts>>;

  /** Bands to shade between pairs of series. */
  bands?: readonly ChartBand[];
}

/**
 * A band a `Chart` shades between two of its series, under
 * them, such as a heating and a cooling setpoint: each series
 * holds its value until its next, as a step. Either may be the
 * higher; it is shaded wherever both have a value.
 */
export interface ChartBand {
  /** The `Series.id` of the series along one edge. */
  from: string;

  /** The `Series.id` of the series along the other edge. */
  to: string;
}

/** Options for one series in a `Chart`. */
export interface SeriesOpts {
  /** Label to show instead of the series' own. */
  label?: string;

  /** Any CSS color, such as "var(--astra-chart-3)". */
  color?: string;

  /**
   * How to plot it: "line", "step", or "area". Defaults to
   * "step" for bool and enum points, and "line" otherwise.
   */
  plot?: SeriesPlot;
}

/** How a series is plotted: see `SeriesOpts.plot`. */
export type SeriesPlot = "line" | "step" | "area";

/**
 * Named time range, by day in the chart's time zone: "today",
 * "yesterday", or the last 7, 30, or 365 days including today:
 * "week", "month", or "year".
 */
export type RangePreset = "today" | "yesterday" | "week" | "month" | "year";

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** How often a live chart reads its sources again, in ms. */
const REFRESH = 60_000;

/** Most series one chart shows: one per palette color. */
const MAX_SERIES = 8;

/**
 * Least width of the value gutter left of the plot, in px: room
 * for labels such as "420 ppm".
 */
const MIN_LEFT = 64;

/** SVG namespace. */
const SVG_NS = "http://www.w3.org/2000/svg";

/** Count of clip paths made, to give each a unique id. */
let clipIds = 0;

/** Series read for a range, and every time any of them has. */
interface ChartData {
  range: TimeRange;
  series: Series[];
  ts: number[];
}

/** Where the plot was last drawn, for hovering. */
interface Layout {
  x: (t: number) => number;
  y: (v: number) => number;
  left: number;
  pw: number;
  w: number;
  range: TimeRange;
}

/** Return every time in `series` within `range`, sorted. */
function unionTs(series: readonly Series[], range: TimeRange): number[] {
  const all = new Set<number>();
  for (const s of series) {
    for (const t of s.ts) {
      if (t >= range.start && t < range.end) all.add(t);
    }
  }
  return [...all].sort((a, b) => a - b);
}

/**
 * Return the value of `s` at each of `ts`: the one at or last
 * before it, as a step holds it; `null` before its first.
 */
function heldVals(s: Series, ts: readonly number[]): (number | null)[] {
  let j = -1;
  return ts.map((t) => {
    while (j + 1 < s.ts.length && s.ts[j + 1] <= t) j++;
    return j < 0 ? null : s.vals[j];
  });
}

/** Return the values of `s` within `range`, without gaps. */
function valsIn(s: Series, range: TimeRange): number[] {
  const vals: number[] = [];
  s.ts.forEach((t, i) => {
    const v = s.vals[i];
    if (v !== null && t >= range.start && t < range.end) vals.push(v);
  });
  return vals;
}

/** Return a legend or tooltip key: a short line, or a swatch. */
function key(color: string, area: boolean): HTMLElement {
  const elem = html`<span class="astra-chart-key"></span>`;
  elem.classList.toggle("is-area", area);
  elem.style.background = color;
  return elem;
}

/** Return an SVG text label at `x`, `y`. */
function text(s: string, x: number, y: number, anchor: string, baseline: string): SVGElement {
  const elem = svg("text", { class: "astra-chart-label", x, y, "text-anchor": anchor, "dominant-baseline": baseline });
  elem.textContent = s;
  return elem;
}

/** Return a new SVG element with `attrs` and `children`. */
function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
  children: Node[] = [],
): SVGElementTagNameMap[K] {
  const elem = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    elem.setAttribute(k, String(v));
  }
  elem.append(...children);
  return elem;
}
