// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { html } from "@astra-obi/client/dom";
import { type FindingRange, RANGES } from "./findings.ts";

//////////////////////////////////////////////////////////////////////////
// rangePicker
//////////////////////////////////////////////////////////////////////////

/**
 * Return a segmented control to pick the months to see findings
 * over: This month, Last month, or the last 3, 6, or 12 months.
 * `selected` starts picked, and `onPick` is called each time
 * another range is picked.
 */
export function rangePicker(selected: FindingRange, onPick: (range: FindingRange) => void): HTMLElement {
  const buttons = RANGES.map((r) => {
    const button = html`
      <button type="button" title="${r.title}" aria-pressed="${String(r.range === selected)}">
        ${r.label}
      </button>`;
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
      onPick(r.range);
    });
    return button;
  });
  return html`<div class="range-picker" role="group" aria-label="Months">${buttons}</div>`;
}
