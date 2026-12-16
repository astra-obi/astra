// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Shell: the frame around every view
//
//   header   brand (a link to /), the project's name, a tab per app, and the
//            account menu
//   content  the current view
//

import { signout } from "./auth.ts";
import type { UserInfo } from "./user-info.ts";
import { type ColorScheme, getColorScheme, setColorScheme } from "./color-scheme.ts";
import { el, placeUnder } from "./dom.ts";
import { appUrl, projActionUrl } from "./urls.ts";

/** The app shell, mounted into a root element. Views render into `content`. */
export class Shell {

  /** Header element. */
  readonly header: HTMLElement;

  /** Content container element. */
  readonly content: HTMLElement;

  /** Current project element: an icon and the name; hidden until the name is set. */
  readonly #proj: HTMLElement;

  /** Current project name element, inside `#proj`. */
  readonly #projName: HTMLElement;

  /** App tabs element. */
  readonly #tabs: HTMLElement;

  /** Build the shell for `user`, and mount it into `root`, replacing what it holds. */
  constructor(root: HTMLElement, user: UserInfo) {
    // init proj container; hidden until the name loads
    this.#projName = el("span", { class: "shell-proj-name" });
    this.#proj = el("span", { class: "shell-proj", hidden: "" }, this.#projName);
    this.#proj.insertAdjacentHTML("afterbegin", buildingIcon);

    // init app tabs
    this.#tabs = el("nav", { class: "shell-tabs", "aria-label": "Apps" });

    // init header
    this.header = el("header", { class: "shell-header" },
      el("a", { class: "shell-brand", href: "/" },
        el("img", { class: "shell-logo-light", src: "/static/brand/astra-logo-light.png", alt: "Astra" }),
        el("img", { class: "shell-logo-dark", src: "/static/brand/astra-logo-dark.png", alt: "Astra" }),
      ),
      this.#proj,
      this.#tabs,
      accountMenu(user),
    );

    // init content
    this.content = el("main", { class: "shell-content" });

    // mount
    root.classList.add("shell");
    root.replaceChildren(this.header, this.content);
  }

  /** Show `name` as the current project's; its title holds it whole, for a name cut short. */
  setProjName(name: string): void {
    this.#projName.textContent = name;
    this.#proj.title = name;
    this.#proj.hidden = false;
  }

  /** Set the app tabs: one link per app, in order, in the current project. */
  setApps(apps: { id: string; label: string }[]): void {
    this.#tabs.replaceChildren(
      ...apps.map((app) => el("a", { href: appUrl(app.id), "data-app": app.id }, el("span", { "data-label": app.label }, app.label))),
    );
  }

  /** Mark app `id`'s tab as the current one. */
  setCurrentApp(id: string): void {
    for (const tab of this.#tabs.querySelectorAll("a")) {
      if (tab.dataset.app === id) {
        tab.setAttribute("aria-current", "page");
      } else {
        tab.removeAttribute("aria-current");
      }
    }
  }
}

/** The Appearance choices, in menu order. */
const schemes: { value: ColorScheme; label: string; title: string }[] = [
  { value: "auto", label: "Auto", title: "Match the system" },
  { value: "light", label: "Light", title: "Always light" },
  { value: "dark", label: "Dark", title: "Always dark" },
];

/**
 * The account menu: a button in the header opening a dropdown
 * with the user, Appearance, Refresh project data, and Sign out.
 */
function accountMenu(user: UserInfo): HTMLElement {
  const button = el("button", {
    type: "button",
    class: "shell-account-button",
    popovertarget: "shell-account-menu",
    "aria-label": `Account: ${user.name}`,
    title: user.name,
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

  // Refresh project data: the server reads the project again
  // now, not when its cache next expires; reload to show it
  const refreshButton = el("button", { type: "button", class: "shell-menu-item" }, "Refresh project data");
  refreshButton.addEventListener("click", async () => {
    refreshButton.disabled = true;
    const res = await fetch(projActionUrl("refresh"), { method: "POST" }).catch(() => undefined);
    if (res?.ok) {
      location.reload();
      return;
    }
    refreshButton.textContent = "Could not refresh: try again";
    refreshButton.disabled = false;
  });

  // Sign out: end the session, then start over at sign-in
  const signoutButton = el("button", { type: "button", class: "shell-menu-item" }, "Sign out");
  signoutButton.addEventListener("click", () => {
    signoutButton.disabled = true;
    signout();
  });

  const menu = el("div", { id: "shell-account-menu", popover: "", class: "shell-menu" },
    el("div", { class: "shell-menu-user" },
      el("div", { class: "shell-menu-name" }, user.name),
      el("div", { class: "shell-menu-username" }, user.username),
    ),
    el("div", { class: "shell-menu-label" }, "Appearance"),
    el("div", { class: "shell-segmented", role: "group", "aria-label": "Appearance" }, ...choices),
    el("hr", { class: "shell-menu-divider" }),
    refreshButton,
    signoutButton,
  );
  placeUnder(menu, button, "right");

  return el("div", { class: "shell-account" }, button, menu);
}

/** Tabler's "building" icon (MIT), until the client has an icon set. */
const buildingIcon =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M3 21l18 0"/><path d="M9 8l1 0"/><path d="M9 12l1 0"/><path d="M9 16l1 0"/><path d="M14 8l1 0"/>' +
  '<path d="M14 12l1 0"/><path d="M14 16l1 0"/><path d="M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16"/></svg>';

/** Tabler's "user" icon (MIT), until the client has an icon set. */
const userIcon =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0"/><path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/></svg>';
