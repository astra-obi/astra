// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Color scheme: auto, light, dark
//
// Saved in the browser and applied as data-color-scheme on <html>; the page's
// pre-paint script applies it too, before the first paint, so it never flashes.
//

export type ColorScheme = "auto" | "light" | "dark";

const KEY = "astra.color-scheme";

/** The saved color scheme, or "auto" if none. */
export function getColorScheme(): ColorScheme {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark") {
      return v;
    }
  } catch {
    // storage unavailable (private modes): use the default
  }
  return "auto";
}

/** Save and apply a color scheme. */
export function setColorScheme(scheme: ColorScheme): void {
  try {
    if (scheme === "auto") {
      localStorage.removeItem(KEY);
    } else {
      localStorage.setItem(KEY, scheme);
    }
  } catch {
    // not saved, but still applied for this visit
  }
  if (scheme === "auto") {
    delete document.documentElement.dataset.colorScheme;
  } else {
    document.documentElement.dataset.colorScheme = scheme;
  }
}
