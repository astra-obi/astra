// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// DOM helpers for framework-free UI code
//

/** @nodoc A child for `el()`. `undefined` and `false` are skipped, so `cond && el(...)` works. */
export type Child = Node | string | undefined | false;

/**
 * Create an element with attributes and children (the "hyperscript" pattern):
 *
 *   el("a", { class: "astra-button", href: "/" }, "Home")
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    e.setAttribute(name, value);
  }
  for (const child of children) {
    if (child !== undefined && child !== false) {
      e.append(child);
    }
  }
  return e;
}

/** @nodoc Place a popover under its button each time it opens, aligned to the button's left or right edge. */
export function placeUnder(popover: HTMLElement, button: HTMLElement, align: "left" | "right"): void {
  popover.addEventListener("toggle", (e) => {
    if ((e as ToggleEvent).newState !== "open") {
      return;
    }
    const b = button.getBoundingClientRect();
    popover.style.top = `${b.bottom + 6}px`;
    if (align === "right") {
      popover.style.left = "auto";
      popover.style.right = `${Math.max(8, window.innerWidth - b.right)}px`;
    } else {
      popover.style.left = `${b.left}px`;
      popover.style.right = "auto";
    }
  });
}
