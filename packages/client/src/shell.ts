// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Shell: the frame around every view
//
//   header   brand and the project's name
//   content  the current view
//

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
    const brand = document.createElement("img");
    brand.className = "shell-brand";
    brand.src       = "/static/brand/astra-logo-light.png";
    brand.alt       = "Astra";

    this.#projName = document.createElement("span");
    this.#projName.className = "shell-proj";

    this.header = document.createElement("header");
    this.header.className = "shell-header";
    this.header.append(brand, this.#projName);

    this.content = document.createElement("main");
    this.content.className = "shell-content";

    root.classList.add("shell");
    root.replaceChildren(this.header, this.content);
  }

  /** Update project name. */
  setProjName(name: string): void {
    this.#projName.textContent = name;
  }
}
