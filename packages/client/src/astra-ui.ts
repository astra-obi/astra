// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra UI: client side browser entry point
//

export const AstraUi = {
  /** Boot Astra user interface. */
  async boot(root: HTMLElement): Promise<void> {
    // TODO FIXIT
    root.replaceChildren("Hello, World from AstraUi");
  },
};

await AstraUi.boot(document.body);
