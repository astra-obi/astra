// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Shell: the frame around every view
//
//   header   brand, the project's name, and the account menu
//   content  the current view
//

import { type ColorScheme, getColorScheme, setColorScheme } from "./color-scheme.ts";
import { el, placeUnder } from "./dom.ts";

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
      el("img", { class: "shell-logo-light", src: "/static/brand/astra-logo-light.png", alt: "Astra" }),
      el("img", { class: "shell-logo-dark", src: "/static/brand/astra-logo-dark.png", alt: "Astra" }),
      this.#projName,
      accountMenu(),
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

/** The Appearance choices, in menu order. */
const schemes: { value: ColorScheme; label: string; title: string }[] = [
  { value: "auto", label: "Auto", title: "Match the system" },
  { value: "light", label: "Light", title: "Always light" },
  { value: "dark", label: "Dark", title: "Always dark" },
];

/** The account menu: a button in the header opening a dropdown with Appearance. */
function accountMenu(): HTMLElement {
  const button = el("button", {
    type: "button",
    class: "shell-account-button",
    popovertarget: "shell-account-menu",
    "aria-label": "Account",
    title: "Account",
  });
  button.innerHTML = userIcon;

  // Appearance: one click each; the menu stays open so the change shows at once
  const choices = schemes.map((s) => {
    const b = el("button", { type: "button", title: s.title }, s.label);
    b.addEventListener("click", () => {
      setColorScheme(s.value);
      showScheme(s.value);
    });
    return b;
  });
  const showScheme = (scheme: ColorScheme) => {
    for (const [i, s] of schemes.entries()) {
      choices[i].setAttribute("aria-pressed", String(s.value === scheme));
    }
  };
  showScheme(getColorScheme());

  const menu = el("div", { id: "shell-account-menu", popover: "", class: "shell-menu" },
    el("div", { class: "shell-menu-label" }, "Appearance"),
    el("div", { class: "shell-segmented", role: "group", "aria-label": "Appearance" }, ...choices),
  );
  placeUnder(menu, button, "right");

  return el("div", { class: "shell-account" }, button, menu);
}

/** Tabler's "user" icon (MIT), until the client has an icon set. */
const userIcon =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0"/><path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/></svg>';
