// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Shell: the frame around every view
//
//   header   brand (a link to /), the project menu, a tab per app, and the
//            account menu
//   sidebar  the current app's sidebar, left of the content; hidden if none
//   content  the current view
//

import { signout } from "./auth.ts";
import type { UserInfo } from "./user-info.ts";
import { type ColorScheme, getColorScheme, setColorScheme } from "./color-scheme.ts";
import { html, placeUnder } from "./dom.ts";
import { icon } from "./icon.ts";
import { pageUrl, projHomeUrl } from "./urls.ts";

/** The app shell, mounted into a root element. Views render into `content`. */
export class Shell {

  /** Header element. */
  readonly header: HTMLElement;

  /** Sidebar container element; hidden while it holds nothing. */
  readonly sidebar: HTMLElement;

  /** Content container element. */
  readonly content: HTMLElement;

  /**
   * Project menu: a button with the current project's name,
   * opening a list of the projects to move to; hidden until the
   * name is set.
   */
  readonly #proj: HTMLElement;

  /** Button opening the project menu, inside `#proj`. */
  readonly #projButton: HTMLButtonElement;

  /** Current project name element, inside `#projButton`. */
  readonly #projName: HTMLElement;

  /** List of projects in the project menu. */
  readonly #projList: HTMLElement;

  /** Projects in the menu, once set; none until then. */
  #projs: readonly ProjChoice[] = [];

  /** Id of the current project, once the menu is set. */
  #projId: string | undefined;

  /** Id of the current app, once set. */
  #appId: string | undefined;

  /** App tabs element. */
  readonly #tabs: HTMLElement;

  /** Build the shell for `user`, and mount it into `root`, replacing what it holds. */
  constructor(root: HTMLElement, user: UserInfo) {
    // init the project menu; hidden until the name loads, and
    // a plain label until there are other projects to move to
    this.#projName = html`<span class="shell-proj-name"></span>`;
    this.#projButton = html`
      <button type="button" class="shell-proj-button" popovertarget="shell-proj-menu" disabled>
        ${icon("building")}${this.#projName}
      </button>` as HTMLButtonElement;
    const chevron = icon("chevron-down");
    chevron.classList.add("shell-proj-chevron");
    this.#projButton.append(chevron);
    this.#projList = html`<div class="shell-proj-list" role="list"></div>`;
    const menu = html`
      <div id="shell-proj-menu" popover class="shell-menu shell-proj-menu">
        <div class="shell-menu-label">Projects</div>
        ${this.#projList}
      </div>`;
    placeUnder(menu, this.#projButton, "left");
    this.#proj = html`<div class="shell-proj" hidden>${this.#projButton}${menu}</div>`;

    // init app tabs
    this.#tabs = html`<nav class="shell-tabs" aria-label="Apps"></nav>`;

    // init header
    this.header = html`
      <header class="shell-header">
        <a class="shell-brand" href="/">
          <img class="shell-logo-light" src="/static/brand/astra-logo-shell-light.svg" alt="Astra">
          <img class="shell-logo-dark" src="/static/brand/astra-logo-shell-dark.svg" alt="Astra">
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
    this.#projButton.title = name;
    this.#proj.hidden = false;
  }

  /**
   * Set the projects the project menu moves to, with `current`
   * the id of the one shown. With only one, the menu stays a
   * plain label.
   */
  setProjs(projs: readonly ProjChoice[], current: string): void {
    this.#projs = projs;
    this.#projId = current;
    this.#projButton.disabled = projs.length < 2;
    this.#renderProjs();
  }

  /** Set the app tabs: one link per app, in order, in the current project. */
  setApps(apps: { id: string; label: string }[]): void {
    this.#tabs.replaceChildren(
      ...apps.map((app) => html`<a href="${pageUrl(app.id)}" data-app="${app.id}"><span data-label="${app.label}">${app.label}</span></a>`),
    );
  }

  /** Mark app `id`'s tab as the current one. */
  setCurrentApp(id: string): void {
    this.#appId = id;
    this.#renderProjs();
    for (const tab of this.#tabs.querySelectorAll("a")) {
      if (tab.dataset.app === id) {
        tab.setAttribute("aria-current", "page");
      } else {
        tab.removeAttribute("aria-current");
      }
    }
  }

  /**
   * Fill the project menu: a link per project to the current
   * app's home in it, since a page's path names things, such as
   * "a.27", that only one project has. The current project is
   * checked.
   */
  #renderProjs(): void {
    this.#projList.replaceChildren(...this.#projs.map((p) => {
      const id = String(p.id);
      const current = id === this.#projId;
      const link = html`
        <a class="shell-proj-item" role="listitem" href="${projHomeUrl(id, this.#appId)}"
           aria-current="${current ? "page" : null}">
          <span class="shell-proj-item-name">${p.name}</span>
          ${p.city ? html`<span class="shell-proj-item-city">${p.city}</span>` : null}
        </a>`;
      const check = icon("check");
      check.classList.add("shell-proj-check");
      link.prepend(check);
      return link;
    }));
  }
}

//////////////////////////////////////////////////////////////////////////
// Project menu
//////////////////////////////////////////////////////////////////////////

/** A project the project menu can move to. */
export interface ProjChoice {
  /** Project id. */
  id: number;

  /** Display name of the project. */
  name: string;

  /** City it is in, if known: "Richmond, VA". */
  city?: string;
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
  button.append(icon("user"));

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
