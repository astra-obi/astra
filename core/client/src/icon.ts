// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// icon
//////////////////////////////////////////////////////////////////////////

/**
 * Return icon for given `name` as SVG element.  If the name is
 * not found, returns an blank placeholder.
 *
 *     button.append(icon("refresh"));
 *
 * By default icons are rendered as 16x16 in the current text
 * color. Customize using CSS `width`, `height`, `color` and
 * `stroke-width`.
 */
export function icon(name: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "astra-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `/static/icons/${encodeURIComponent(name)}.svg#i`);
  svg.append(use);
  return svg;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** The SVG namespace. */
const SVG_NS = "http://www.w3.org/2000/svg";
