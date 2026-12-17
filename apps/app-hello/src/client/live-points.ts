// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point, PointVal } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import { el } from "@astra-obi/client/dom";

//////////////////////////////////////////////////////////////////////////
// livePoints
//////////////////////////////////////////////////////////////////////////

/**
 * Return a table of `points`, of source `sourceId`, with their
 * values, kept live through `cx`. Each value that changes
 * flashes; if the values cannot be read, the table says so, and
 * keeps the old.
 *
 * The points come from the project (Proj.points); only their
 * values are read, through `cx`, which reads them again every
 * so often, and stops when the page hides.
 */
export function livePoints(cx: AppContext, sourceId: string, points: readonly Point[]): HTMLElement {
  if (points.length === 0) {
    return el("p", { class: "none" }, "None");
  }
  const cells = new Map(points.map((p) => [p.id, el("td", { class: "val" })]));
  const status = el("p", { class: "live" }, "Reading values...");
  const table = el("table", { class: "list" },
    el("thead", {}, el("tr", {},
      el("th", {}, "Name"), el("th", {}, "Value"), el("th", {}, "Type"), el("th", {}, "Id"),
    )),
    el("tbody", {}, ...points.map((p) =>
      el("tr", {},
        el("td", {}, p.name, p.desc ? el("div", { class: "desc" }, p.desc) : undefined),
        cells.get(p.id) ?? el("td"),
        el("td", {}, el("span", { class: "type" }, p.type)),
        el("td", {}, el("span", { class: "id" }, p.id)),
      ),
    )),
  );

  let first = true;
  cx.watchValues(sourceId,
    (vals) => {
      show(points, cells, vals, !first);
      first = false;
      status.replaceChildren(el("span", { class: "dot" }), `Live, updated ${new Date().toLocaleTimeString()}`);
      status.classList.remove("stale");
    },
    (err) => {
      console.error("hello: could not read values", err);
      status.replaceChildren(el("span", { class: "dot" }), "Not updating: could not read values; trying again");
      status.classList.add("stale");
    },
  );
  return el("div", {}, status, table);
}

/**
 * Show `vals` in their `cells`; flash each that changed, if
 * `flashChanged`.
 */
function show(points: readonly Point[], cells: Map<string, HTMLElement>, vals: readonly PointVal[], flashChanged: boolean): void {
  for (const v of vals) {
    const p = points.find((x) => x.id === v.id);
    const cell = cells.get(v.id);
    if (p === undefined || cell === undefined) {
      continue;
    }
    const text = pointValue(p, v);
    if (cell.textContent !== text) {
      cell.textContent = text;
      cell.classList.toggle("fault", v.status === "fault");
      if (flashChanged) {
        flash(cell);
      }
    }
  }
}

/**
 * Return a point's value for display: a number with its unit, a state's
 * name, "on" or "off"; "fault" with its error code; "-" if none.
 */
function pointValue(p: Point, v: PointVal): string {
  if (v.status === "fault") {
    return v.errCode ? `fault: ${v.errCode}` : "fault";
  }
  if (v.val === null || v.val === "na") {
    return "-";
  }
  const state = p.enumStates?.find((s) => s.val === v.val);
  if (state !== undefined) {
    return state.name;
  }
  switch (p.kind) {
    case "bool":
      return v.val === 0 ? "off" : "on";
    case "enum":
      return String(v.val);
    default: {
      const n = v.val.toLocaleString(undefined, { maximumFractionDigits: 2 });
      return p.unit === undefined || p.unit === "" ? n : `${n} ${p.unit}`;
    }
  }
}

/** Flash `cell`'s background, to show its value just changed. */
function flash(cell: HTMLElement): void {
  cell.classList.remove("changed");
  void cell.offsetWidth;   // restart the animation
  cell.classList.add("changed");
}

