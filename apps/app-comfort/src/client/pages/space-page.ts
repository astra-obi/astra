// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point, Space } from "@astra-obi/shared/model";
import { Chart, type RangePreset, type SeriesOpts } from "@astra-obi/client/chart";
import { html } from "@astra-obi/client/dom";
import { Page } from "@astra-obi/client/page";
import { breadcrumb } from "../breadcrumb.ts";
import {
  formatCo2, formatHumidity, formatRange, formatTemp, issuesOf, type Reading, type Room, roomsOf, STATE_LABELS,
  tempState,
} from "../comfort.ts";
import { LiveReadings } from "../live-readings.ts";
import { isPickerRange, rangePicker } from "../range-picker.ts";
import { RoomsView, typeIcon } from "../rooms-view.ts";
import { homeSpace } from "../space-tree.ts";

//////////////////////////////////////////////////////////////////////////
// SpacePage
//////////////////////////////////////////////////////////////////////////

/**
 * The page of a space. A room, a space with none inside it,
 * shows how it is now: its temperature against its setpoints,
 * its air, and what serves it; then charts of them over a range
 * picked for them all. A floor, or a building, shows the rooms
 * inside it, as the Comfort home shows every room.
 */
export default class SpacePage extends Page {

  /**
   * Find the space, and start reading its rooms; Not found if
   * the project has none by the id.
   */
  override async load(): Promise<void> {
    const proj = this.cx.proj();
    const space = proj.space(this.args.id);
    if (space === undefined) {
      this.notFound();
    }
    this.#space = space;
    this.setTitle(space.name);

    const isRoom = ![...proj.spaces()].some((s) => s.parentSpaceId === space.id);
    const rooms = isRoom
      ? roomsOf(proj).filter((r) => r.space.id === space.id)
      : roomsOf(proj, space.id);
    this.#room = isRoom ? (rooms[0] ?? null) : undefined;
    this.#live = new LiveReadings(this.cx, rooms);
    if (!isRoom) {
      this.#view = new RoomsView(this.cx, rooms, this.#live, {
        crumbs: this.#breadcrumb(space),
        icon: typeIcon(this.cx, space),
        title: space.name,
      }, space.id);
    }
    const saved = sessionStorage.getItem(RANGE_KEY);
    this.#range = isPickerRange(saved) ? saved : "today";
    await this.#live.firstRead();
  }

  render(): HTMLElement {
    return this.#view?.render() ?? this.#renderRoom(this.#space!, this.#room ?? null);
  }

  /**
   * Return the page of room `space`: `room` if equipment serves
   * it, else null.
   */
  #renderRoom(space: Space, room: Room | null): HTMLElement {
    const served = room?.assets.map((a) => a.name).join(", ");
    const now = room === null ? undefined : this.#now(room);
    return html`
      <div class="comfort-room">
        ${this.#breadcrumb(space)}
        <header class="room-head">
          <div class="room-title">
            <div class="space-title">${typeIcon(this.cx, space)}<h1>${space.name}</h1>${now?.verdict}</div>
            ${served && html`<p class="room-sub">Served by ${served}</p>`}
          </div>
          ${now?.readings}
        </header>
        ${room === null
          ? html`<p class="comfort-note">No equipment serves this room in the model.</p>`
          : room.points.temp === undefined
            ? html`<p class="comfort-note">Its equipment does not measure the room's temperature.</p>`
            : null}
        ${room && this.#trends(room)}
      </div>`;
  }

  /**
   * Return how `room` is now, kept live: its `verdict`, whether
   * it is in range, to go by its name; and its `readings`, its
   * temperature, setpoints and air, then anything wrong.
   */
  #now(room: Room): { verdict: HTMLElement; readings: HTMLElement } {
    const live = this.#live!;
    const verdict = html`<span class="room-verdict"></span>`;
    const stats = html`<dl class="room-stats"></dl>`;
    const issues = html`<ul class="room-issues"></ul>`;
    const readings = html`<div class="room-now">${stats}${issues}</div>`;
    const update = () => {
      const r: Reading = live.reading(room) ?? {};
      const state = tempState(r);
      const stale = live.isStale(room);
      verdict.dataset.state = state;
      verdict.textContent = STATE_LABELS[state];
      verdict.classList.toggle("is-stale", stale);
      readings.classList.toggle("is-stale", stale);
      const stat = (label: string, value: string) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`;
      stats.replaceChildren(
        stat("Temperature", formatTemp(r.temp, r.unit)),
        stat("Setpoints", formatRange(r)),
        ...(r.humidity === undefined ? [] : [stat("Humidity", formatHumidity(r.humidity))]),
        ...(r.co2 === undefined ? [] : [stat("CO₂", formatCo2(r.co2))]),
        ...(r.occupied === undefined ? [] : [stat("Occupancy", r.occupied ? "Occupied" : "Unoccupied")]),
      );
      // the verdict already says too warm or too cold
      issues.replaceChildren(...issuesOf(r)
        .filter((i) => i.kind !== "warm" && i.kind !== "cold")
        .map((i) => html`<li class="is-${i.kind}"><strong>${i.reading}</strong> ${i.off}</li>`));
    };
    update();
    live.onChange(update);
    return { verdict, readings };
  }

  /**
   * Return charts of `room` over the range picked: its
   * temperature with its setpoints, then its humidity and its
   * CO₂, each a chart of its own; null if it has none of them.
   * A bar above them, which sticks to the top as the page
   * scrolls, picks the range for them all.
   */
  #trends(room: Room): HTMLElement | null {
    const proj = this.cx.proj();
    const { temp, setpoints, humidity, co2 } = room.points;
    const groups: { label: string; points: Point[] }[] = [
      { label: "Temperature", points: temp === undefined ? [] : [temp, ...setpoints] },
      { label: "Humidity", points: humidity === undefined ? [] : [humidity] },
      { label: "CO₂", points: co2 === undefined ? [] : [co2] },
    ].filter((g) => g.points.length > 0);
    if (groups.length === 0) {
      return null;
    }
    // setpoints change in steps, in a quieter color than the
    // temperature
    const series: Record<string, SeriesOpts> = Object.fromEntries(
      setpoints.map((p) => [p.id, { plot: "step", color: "var(--astra-chart-axis)" }]),
    );
    // a range between two setpoints is shaded
    const bands = setpoints.length === 2 ? [{ from: setpoints[0].id, to: setpoints[1].id }] : [];
    this.#charts = groups.map((g) => new Chart({
      sources: [this.cx.trends(g.points.map((p) => p.id))],
      range: this.#range,
      tz: proj.meta.tz,
      label: `${room.space.name} ${g.label}`,
      series,
      bands,
    }));
    return html`
      <section class="room-trends" aria-label="Trends">
        <div class="room-trends-bar" role="toolbar" aria-label="Trend range">
          ${rangePicker(this.#range, (r) => this.#pickRange(r))}
        </div>
        ${this.#charts.map((c) => c.elem)}
      </section>`;
  }

  /**
   * Show every chart over range `range`, and remember it for
   * the next room shown.
   */
  #pickRange(range: RangePreset): void {
    this.#range = range;
    sessionStorage.setItem(RANGE_KEY, range);
    for (const c of this.#charts) c.setRange(range);
  }

  /**
   * Return the breadcrumb of `space`: "Headquarters › Floor 2 ›
   * Room 201", from the home space, if the project has one;
   * else "Comfort › …". The home space's own page has none.
   */
  #breadcrumb(space: Space): HTMLElement | undefined {
    const proj = this.cx.proj();
    const above: Space[] = [];
    const seen = new Set([space.id]);
    for (let s = proj.space(space.parentSpaceId ?? ""); s !== undefined && !seen.has(s.id); s = proj.space(s.parentSpaceId ?? "")) {
      above.unshift(s);
      seen.add(s.id);
    }
    // the home space's page is the home, so it starts the
    // trail, rather than "Comfort"; on its own page there is none
    const home = homeSpace(proj, roomsOf(proj));
    if (home?.id === space.id) {
      return undefined;
    }
    return breadcrumb([
      ...(home === undefined ? [{ label: "Comfort", href: this.cx.pageUrl() }] : []),
      ...above.map((s) => ({ label: s.name, href: s.id === home?.id ? this.cx.pageUrl() : this.cx.pageUrl(s.id) })),
      { label: space.name },
    ]);
  }


  /** The space shown, once loaded. */
  #space: Space | undefined;

  /**
   * The room shown: null if equipment does not serve it;
   * `undefined` if the space is no room.
   */
  #room: Room | null | undefined;

  /** How its rooms are now, once loaded. */
  #live: LiveReadings | undefined;

  /** The view of the rooms inside it, if it is no room. */
  #view: RoomsView | undefined;

  /** Time range of the charts. */
  #range: RangePreset = "today";

  /** Charts of the room's trends. */
  #charts: Chart[] = [];
}

/** Session key of the range last picked, kept across rooms. */
const RANGE_KEY = "astra.comfort.range";
