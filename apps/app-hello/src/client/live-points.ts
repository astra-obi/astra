// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point, PointVal } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import { html } from "@astra-obi/client/dom";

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
    return html`<p class="none">None</p>`;
  }
  const cells = new Map(points.map((p) => [p.id, html`<td class="val"></td>`]));
  const rows = points.map((p) => html`
    <tr>
      <td>${p.name}${p.desc && html`<div class="desc">${p.desc}</div>`}</td>
      ${cells.get(p.id)}
      <td><span class="type">${p.type}</span></td>
      <td><span class="id">${p.id}</span></td>
    </tr>`);
  const status = html`<p class="live">Reading values...</p>`;

  let first = true;
  cx.watchValues(sourceId,
    (vals) => {
      show(points, cells, vals, !first);
      first = false;
      status.replaceChildren(html`<span class="dot"></span>`, `Live, updated ${new Date().toLocaleTimeString()}`);
      status.classList.remove("stale");
    },
    (err) => {
      console.error("hello: could not read values", err);
      status.replaceChildren(html`<span class="dot"></span>`, "Not updating: could not read values; trying again");
      status.classList.add("stale");
    },
  );
  return html`
    <div>
      ${status}
      <table class="list">
        <thead><tr><th>Name</th><th>Value</th><th>Type</th><th>Id</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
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

