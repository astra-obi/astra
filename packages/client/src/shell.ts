// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Shell: the frame around every view
//
//   header   brand and the project's name
//   content  the current view
//

import { el } from "./dom.ts";

/** The app shell, mounted into a root element. Views render into `content`. */
export class Shell {

  /** Header element. */
  readonly header: HTMLElement;

  /** Content container element. */
  readonly content: HTMLElement;

  /** Current project name element. */
  readonly #projName: HTMLElement;

  /** Build the shell and mount it into `root`, replacing what it holds. */
  constructor(root: HTMLElement) {
    // init proj_name container
    this.#projName = el("span", { class: "shell-proj" });

    // init header
    this.header = el("header", { class: "shell-header" },
      el("img", { class: "shell-brand", src: "/static/brand/astra-logo-light.png", alt: "Astra" }),
      this.#projName,
    );

    // init content
    this.content = el("main", { class: "shell-content" });

    // mount
    root.classList.add("shell");
    root.replaceChildren(this.header, this.content);
  }

  /** Update project name. */
  setProjName(name: string): void {
    this.#projName.textContent = name;
  }
}
