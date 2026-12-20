// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { html } from "@astra-obi/client/dom";

//////////////////////////////////////////////////////////////////////////
// Crumb
//////////////////////////////////////////////////////////////////////////

/** A step in a breadcrumb. */
export interface Crumb {
  /** Text shown for the step. */
  label: string;

  /** URL of the step's page; `undefined` for the page shown. */
  href?: string;
}

//////////////////////////////////////////////////////////////////////////
// breadcrumb
//////////////////////////////////////////////////////////////////////////

/**
 * Return a breadcrumb of `crumbs`, top first: "Findings ›
 * Simultaneous heating and cooling". The last is the page
 * shown.
 */
export function breadcrumb(crumbs: readonly Crumb[]): HTMLElement {
  const last = crumbs.length - 1;
  return html`
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <ol>
        ${crumbs.map((c, i) => html`
          <li aria-current="${i === last && "page"}">
            ${c.href === undefined ? c.label : html`<a href="${c.href}">${c.label}</a>`}
          </li>`)}
      </ol>
    </nav>`;
}
