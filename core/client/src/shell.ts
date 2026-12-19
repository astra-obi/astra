// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Shell: the frame around every view
//
//   header   brand (a link to /), the project menu, a tab per app, and the
//            account menu
//   sidebar  the current app's sidebar, left of the content; hidden if none
//   content  the current view
//   live     the live values indicator, in the bottom-right corner while
//            the page reads live values
//

import { signout } from "./auth.ts";
import type { UserInfo } from "./user-info.ts";
import { type ColorScheme, getColorScheme, setColorScheme } from "./color-scheme.ts";
import { html, placeAbove, placeUnder } from "./dom.ts";
import { icon } from "./icon.ts";
import { LIVE_INTERVAL, type LiveStatus } from "./live-status.ts";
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

  /**
   * Build the shell for `user`, showing the state of the live
   * values in `liveStatus`, and mount it into `root`, replacing
   * what it holds.
   */
  constructor(root: HTMLElement, user: UserInfo, liveStatus: LiveStatus) {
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
    root.replaceChildren(this.header, this.sidebar, this.content, liveIndicator(liveStatus));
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

//////////////////////////////////////////////////////////////////////////
// Live indicator
//////////////////////////////////////////////////////////////////////////

/**
 * The live values indicator: a quiet badge in the bottom-right
 * corner, shown while the page reads live values, saying when
 * they were last read; in the warn color, saying so, while reads
 * fail. It opens a popup with the details.
 */
function liveIndicator(status: LiveStatus): HTMLElement {
  const label = html`<span></span>`;
  const button = html`
    <button type="button" class="shell-live" popovertarget="shell-live-details" hidden>
      <span class="shell-live-dot"></span>${label}
    </button>`;
  const details = html`<dl></dl>`;
  const popup = html`
    <div id="shell-live-details" popover class="shell-menu shell-live-details">
      <div class="shell-menu-label">Live values</div>
      ${details}
    </div>`;
  placeAbove(popup, button, "right");

  const time = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
  const timeSecs = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });
  const render = () => {
    button.hidden = !status.active;
    if (!status.active) {
      popup.hidePopover?.();
      return;
    }
    const last = status.lastRead;
    const stale = status.failing > 0;
    const text = stale
      ? (last === undefined ? "Not updating · retrying" : `Not updating · last read ${time.format(last)}`)
      : (last === undefined ? "Reading values..." : `Updated ${time.format(last)}`);
    label.textContent = text;
    button.classList.toggle("is-stale", stale);
    button.setAttribute("aria-label", `Live values: ${text}`);

    const row = (k: string, v: string) => [html`<dt>${k}</dt>`, html`<dd>${v}</dd>`];
    const sources = status.failing > 0 ? `${status.failing} of ${status.count} not updating` : String(status.count);
    details.replaceChildren(
      ...row("Status", stale ? "Not updating" : last === undefined ? "Reading" : "Live"),
      ...row("Last read", last === undefined ? "Not yet" : timeSecs.format(last)),
      ...row("Refreshes", `Every ${LIVE_INTERVAL / 1000} s`),
      ...row("Sources", sources),
      ...(stale ? row("Error", status.error ?? "Unknown") : []),
    );
  };
  status.onChange(render);
  render();
  return html`<div class="shell-live-corner">${button}${popup}</div>`;
}

//////////////////////////////////////////////////////////////////////////
// Account menu
//////////////////////////////////////////////////////////////////////////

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
            aria-label="Account: ${user.name}" title="${user.name}">${initials(user)}</button>`;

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

/** Return `user`'s initials: "AF" for "Andy Frank", "A" for "andy". */
function initials(user: UserInfo): string {
  const words = (user.name || user.username).trim().split(/\s+/);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 1);
  return letters.toUpperCase();
}
