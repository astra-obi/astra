// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset } from "@astra-obi/shared/model";
import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";

//////////////////////////////////////////////////////////////////////////
// AssetPage
//////////////////////////////////////////////////////////////////////////

/** Placeholder for the page of one piece of equipment. */
export default class AssetPage extends Page {

  /** Find the asset; Not found if the project has none by the id. */
  override async load(): Promise<void> {
    const asset = this.cx.proj().asset(this.args.id);
    if (asset === undefined) {
      this.notFound();
    }
    this.#asset = asset;
    this.setTitle(asset.name);
  }

  render(): HTMLElement {
    const asset = this.#asset!;
    const type = this.cx.typeDefs().assetTypes.find((t) => t.id === asset.type);
    return html`
      <div>
        <h1>${asset.name}</h1>
        <p>${type?.name ?? asset.type} · ${asset.id}</p>
        <p>Coming soon.</p>
      </div>`;
  }

  /** The asset shown, once loaded. */
  #asset: Asset | undefined;
}
