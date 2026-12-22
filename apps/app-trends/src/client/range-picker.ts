// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { RangePreset } from "@astra-obi/client/chart";
import { html } from "@astra-obi/client/dom";

//////////////////////////////////////////////////////////////////////////
// rangePicker
//////////////////////////////////////////////////////////////////////////

/**
 * Return a segmented control to pick the time range of charts:
 * Today, Yesterday, Week, or Month. `selected` starts picked, and
 * `onPick` is called each time another range is picked.
 */
export function rangePicker(selected: RangePreset, onPick: (range: RangePreset) => void): HTMLElement {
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
  return html`<div class="range-picker" role="group" aria-label="Time range">${buttons}</div>`;
}

/** Return true if `s` is a range the picker offers. */
export function isPickerRange(s: unknown): s is RangePreset {
  return RANGES.some((r) => r.range === s);
}

/** Ranges the picker offers, in order. */
const RANGES: readonly { range: RangePreset; label: string; title: string }[] = [
  { range: "today", label: "Today", title: "Today, from midnight" },
  { range: "yesterday", label: "Yesterday", title: "Yesterday, midnight to midnight" },
  { range: "week", label: "Week", title: "Last 7 days, including today" },
  { range: "month", label: "Month", title: "Last 30 days, including today" },
];
