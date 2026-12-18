// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";

//////////////////////////////////////////////////////////////////////////
// EquipPage
//////////////////////////////////////////////////////////////////////////

/** Placeholder for the Equipment home page: an overview. */
export default class EquipPage extends Page {

  render(): HTMLElement {
    return html`
      <div>
        <h1>Equipment</h1>
        <p>Coming soon.</p>
      </div>`;
  }

}
