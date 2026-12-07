// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// DOM helpers for framework-free UI code
//

/** A child for `el()`. `undefined` and `false` are skipped, so `cond && el(...)` works. */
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
