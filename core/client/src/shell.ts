// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Shell: the frame around every view
//
//   header   brand (a link to /), the project's name, a tab per app, and the
//            account menu
//   sidebar  the current app's sidebar, left of the content; hidden if none
//   content  the current view
//

import { signout } from "./auth.ts";
import type { UserInfo } from "./user-info.ts";
import { type ColorScheme, getColorScheme, setColorScheme } from "./color-scheme.ts";
import { html, placeUnder } from "./dom.ts";
import { pageUrl } from "./urls.ts";

/** The app shell, mounted into a root element. Views render into `content`. */
export class Shell {

  /** Header element. */
  readonly header: HTMLElement;

  /** Sidebar container element; hidden while it holds nothing. */
  readonly sidebar: HTMLElement;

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
    this.#projName = html`<span class="shell-proj-name"></span>`;
    this.#proj = html`<span class="shell-proj" hidden>${this.#projName}</span>`;
    this.#proj.insertAdjacentHTML("afterbegin", buildingIcon);

    // init app tabs
    this.#tabs = html`<nav class="shell-tabs" aria-label="Apps"></nav>`;

    // init header
    this.header = html`
      <header class="shell-header">
        <a class="shell-brand" href="/">
          <img class="shell-logo-light" src="/static/brand/astra-logo-light.png" alt="Astra">
          <img class="shell-logo-dark" src="/static/brand/astra-logo-dark.png" alt="Astra">
        </a>
        ${this.#proj}
        ${this.#tabs}
        ${accountMenu(user)}
      </header>`;

    // init sidebar and content
    this.sidebar = html`<aside class="shell-sidebar" hidden></aside>`;
    this.content = html`<main class="shell-content"></main>`;

    // mount
    root.classList.add("shell");
    root.replaceChildren(this.header, this.sidebar, this.content);
  }

  /** Show `elem` in the sidebar, or hide the sidebar if null. */
  setSidebar(elem: HTMLElement | null): void {
    if (elem === null) {
      this.sidebar.replaceChildren();
      this.sidebar.hidden = true;
    } else {
      this.sidebar.replaceChildren(elem);
      this.sidebar.hidden = false;
    }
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
      ...apps.map((app) => html`<a href="${pageUrl(app.id)}" data-app="${app.id}"><span data-label="${app.label}">${app.label}</span></a>`),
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
 * with the user, Appearance, and Sign out.
 */
function accountMenu(user: UserInfo): HTMLElement {
  const button = html`
    <button type="button" class="shell-account-button" popovertarget="shell-account-menu"
            aria-label="Account: ${user.name}" title="${user.name}"></button>`;
  button.innerHTML = userIcon;

  // Appearance: one click each; the menu stays open so the change shows at once
  const choices = schemes.map((s) => {
    const b = html`<button type="button" title="${s.title}">${s.label}</button>`;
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

  // Sign out: end the session, then start over at sign-in
  const signoutButton = html`<button type="button" class="shell-menu-item">Sign out</button>` as HTMLButtonElement;
  signoutButton.addEventListener("click", () => {
    signoutButton.disabled = true;
    signout();
  });

  const menu = html`
    <div id="shell-account-menu" popover class="shell-menu">
      <div class="shell-menu-user">
        <div class="shell-menu-name">${user.name}</div>
        <div class="shell-menu-username">${user.username}</div>
      </div>
      <div class="shell-menu-label">Appearance</div>
      <div class="shell-segmented" role="group" aria-label="Appearance">${choices}</div>
      <hr class="shell-menu-divider">
      ${signoutButton}
    </div>`;
  placeUnder(menu, button, "right");

  return html`<div class="shell-account">${button}${menu}</div>`;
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
