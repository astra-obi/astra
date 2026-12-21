// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Shell: the frame around every view
//
//   rail     the apps bar, down the left side: brand (a link to /), a
//            link per app, and a handle on its edge to collapse it to
//            icons
//   header   the project menu, and the account menu; along its
//            bottom edge, a bar that slides while the next view loads
//   sidebar  the current app's sidebar, left of the content; hidden if none
//   content  the current view; dimmed while the next one loads,
//            and, if that is slow, a spinner over it naming the
//            app loading
//
// A new view, or a new sidebar, fades in (shell.css).
//   live     the live values indicator, in the bottom-right corner while
//            the page reads live values
//

import { signout } from "./auth.ts";
import type { BrandInfo } from "./brand-info.ts";
import type { UserInfo } from "./user-info.ts";
import { type ColorScheme, getColorScheme, setColorScheme } from "./color-scheme.ts";
import { html, placeAbove, placeUnder } from "./dom.ts";
import { icon } from "./icon.ts";
import { LIVE_INTERVAL, type LiveStatus } from "./live-status.ts";
import { pageUrl, projHomeUrl } from "./urls.ts";

/** The app shell, mounted into a root element. Views render into `content`. */
export class Shell {

  /** Apps bar element, down the left side. */
  readonly rail: HTMLElement;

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

  /** List of app links in the rail. */
  readonly #apps: HTMLElement;

  /** Bar along the header's bottom edge, shown while loading. */
  readonly #progress: HTMLElement;

  /** Timer that shows `#progress`, while it is waiting to. */
  #progressTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Spinner over the content, with a label naming the app
   * loading; shown while a slow view loads.
   */
  readonly #busy: HTMLElement;

  /** Label under the spinner in `#busy`. */
  readonly #busyLabel: HTMLElement;

  /** Timer that shows `#busy`, while it is waiting to. */
  #busyTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Build the shell for `user`, marked with `brand`, showing the
   * state of the live values in `liveStatus`, and mount it into
   * `root`, replacing what it holds.
   */
  constructor(root: HTMLElement, user: UserInfo, brand: BrandInfo, liveStatus: LiveStatus) {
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

    // init rail
    this.#apps = html`<div class="shell-rail-apps"></div>`;
    this.rail = rail(brand, this.#apps);

    // init header
    this.#progress = html`<div class="shell-progress" role="progressbar" aria-label="Loading" hidden></div>`;
    this.header = html`
      <header class="shell-header">
        ${this.#proj}
        ${accountMenu(user)}
        ${this.#progress}
      </header>`;

    // init sidebar and content
    this.sidebar = html`<aside class="shell-sidebar" hidden></aside>`;
    this.content = html`<main class="shell-content"></main>`;
    this.#busyLabel = html`<span class="shell-busy-label"></span>`;
    this.#busy = html`
      <div class="shell-busy" role="status" hidden>
        <div class="shell-busy-panel">${spinner()}${this.#busyLabel}</div>
      </div>`;

    // mount
    root.classList.add("shell");
    root.replaceChildren(this.rail, this.header, this.sidebar, this.content, this.#busy, liveIndicator(liveStatus));
  }

  /**
   * Show `elem` in the sidebar, fading it in, or hide the
   * sidebar if null.
   */
  setSidebar(elem: HTMLElement | null): void {
    if (elem === null) {
      this.sidebar.replaceChildren();
      this.sidebar.hidden = true;
    } else {
      this.sidebar.replaceChildren(elem);
      this.sidebar.hidden = false;
      fadeIn(this.sidebar);
    }
  }

  /**
   * Show `nodes` as the content, in place of what it holds,
   * fading them in. They go in a padded body, so the content,
   * which scrolls, has no padding: a sticky part of a page
   * sticks to its very top.
   */
  setContent(...nodes: Node[]): void {
    this.content.replaceChildren(html`<div class="shell-content-body">${nodes}</div>`);
    this.content.classList.remove("is-leaving");
    fadeIn(this.content);
  }

  /**
   * Show that the next view is loading: the bar along the
   * header's bottom edge, after PROGRESS_DELAY, so a view that
   * loads at once never flashes it; and, after BUSY_DELAY, the
   * spinner over the content, so a slow one never looks stuck.
   * `stopLoading` hides both.
   */
  startLoading(): void {
    this.stopLoading();
    this.#progressTimer = setTimeout(() => {
      this.#progressTimer = undefined;
      this.#progress.hidden = false;
    }, PROGRESS_DELAY);
    this.#busyTimer = setTimeout(() => {
      this.#busyTimer = undefined;
      this.#busyLabel.textContent = this.#busyText();
      this.#busy.hidden = false;
    }, BUSY_DELAY);
  }

  /**
   * Hide the loading bar and spinner, or keep them from
   * showing.
   */
  stopLoading(): void {
    clearTimeout(this.#progressTimer);
    clearTimeout(this.#busyTimer);
    this.#progressTimer = undefined;
    this.#busyTimer = undefined;
    this.#progress.hidden = true;
    this.#busy.hidden = true;
  }

  /**
   * Return the spinner's label: "Loading Comfort…", naming the
   * current app by its rail label, or "Loading…" if there is
   * none yet.
   */
  #busyText(): string {
    const tab = this.#apps.querySelector("a[aria-current]");
    const name = tab?.getAttribute("title");
    return name ? `Loading ${name}…` : "Loading…";
  }

  /**
   * Dim the content, and stop it taking clicks: the view it
   * holds is leaving, and the next is loading. `setContent`
   * undoes it.
   */
  dimContent(): void {
    this.content.classList.add("is-leaving");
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

  /**
   * Set the apps in the rail: a link per app, in order, to its
   * home in the current project, with its icon and name; the name
   * is its tooltip too, for the collapsed rail. `icon` is the URL
   * of the app's icon, if it has one.
   */
  setApps(apps: { id: string; label: string; icon?: string }[]): void {
    this.#apps.replaceChildren(...apps.map((app) => html`
      <a class="shell-rail-item" href="${pageUrl(app.id)}" data-app="${app.id}" title="${app.label}">
        ${appIcon(app.icon)}<span class="shell-rail-label">${app.label}</span>
      </a>`));
  }

  /** Mark app `id`'s link in the rail as the current one. */
  setCurrentApp(id: string): void {
    this.#appId = id;
    this.#renderProjs();
    for (const tab of this.#apps.querySelectorAll("a")) {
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

/** How long a view may load before the loading bar shows, in ms. */
const PROGRESS_DELAY = 150;

/**
 * How long a view may load before the spinner shows, in ms:
 * long enough that only a slow load brings it up.
 */
const BUSY_DELAY = 800;

//////////////////////////////////////////////////////////////////////////
// Spinner
//////////////////////////////////////////////////////////////////////////

/**
 * Return the loading spinner: an arc on a faint ring, turning,
 * that grows and shrinks as it turns (shell.css). Its SVG is in
 * a div, as `html` returns only HTML elements.
 */
function spinner(): HTMLElement {
  return html`
    <div class="shell-spinner">
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle class="shell-spinner-track" cx="22" cy="22" r="16"/>
        <g><circle class="shell-spinner-arc" cx="22" cy="22" r="16"/></g>
      </svg>
    </div>`;
}

//////////////////////////////////////////////////////////////////////////
// Fade in
//////////////////////////////////////////////////////////////////////////

/**
 * Fade `elem` in from clear, starting over if it is already
 * fading: its animation runs again only after a style change
 * without the class, so reading its width in between makes one.
 */
function fadeIn(elem: HTMLElement): void {
  elem.classList.remove("is-entering");
  void elem.offsetWidth;
  elem.classList.add("is-entering");
}

//////////////////////////////////////////////////////////////////////////
// Rail
//////////////////////////////////////////////////////////////////////////

/** Browser storage key of whether the rail is collapsed. */
const RAIL_KEY = "astra.rail";

/**
 * The rail: the apps bar down the left side, holding `brand`
 * and `apps`. Expanded, it shows the logo and each app's icon and
 * name; collapsed, only the brand's mark and the icons. The
 * choice is saved in the browser; with none, it starts collapsed
 * on a narrow window.
 *
 * Three ways toggle it: the handle on its right edge, shown while
 * the pointer is over the rail or the handle has focus; a click
 * on its empty space; and the "[" key, outside a text field.
 */
function rail(brand: BrandInfo, apps: HTMLElement): HTMLElement {
  const handle = html`
    <button type="button" class="shell-rail-handle" aria-keyshortcuts="["></button>` as HTMLButtonElement;
  const elem = html`
    <nav class="shell-rail" aria-label="Apps">
      <a class="shell-brand" href="/" title="Home">
        <span class="shell-brand-logo">
          <img class="shell-logo-light" src="${brand.logo.light}" alt="${brand.name}">
          <img class="shell-logo-dark" src="${brand.logo.dark}" alt="${brand.name}">
        </span>
        <span class="shell-brand-mark">
          <img class="shell-logo-light" src="${brand.mark.light}" alt="${brand.name}">
          <img class="shell-logo-dark" src="${brand.mark.dark}" alt="${brand.name}">
        </span>
      </a>
      ${apps}
      ${handle}
    </nav>`;

  const show = (collapsed: boolean) => {
    elem.classList.toggle("is-collapsed", collapsed);
    const label = collapsed ? "Expand" : "Collapse";
    handle.replaceChildren(icon(collapsed ? "chevron-right" : "chevron-left"));
    handle.title = `${label} ([)`;
    handle.setAttribute("aria-label", label);
    handle.setAttribute("aria-expanded", String(!collapsed));
  };
  const set = (collapsed: boolean) => {
    try {
      localStorage.setItem(RAIL_KEY, collapsed ? "collapsed" : "expanded");
    } catch {
      // not saved, but still applied for this visit
    }
    show(collapsed);
  };
  const isCollapsed = () => elem.classList.contains("is-collapsed");

  handle.addEventListener("click", () => set(!isCollapsed()));

  // empty space: not a link or button, nor inside one. The path
  // is the one at the click: the handle's own click may already
  // have replaced the element clicked, which then has no parent
  elem.addEventListener("click", (e) => {
    const onControl = e.composedPath().some((n) => n instanceof Element && n.matches("a, button"));
    if (!onControl) {
      set(!isCollapsed());
    }
  });

  // the key, unless it is typing into a field or held with others
  document.addEventListener("keydown", (e) => {
    if (e.key !== "[" || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) {
      return;
    }
    e.preventDefault();
    set(!isCollapsed());
  });

  let saved: string | null = null;
  try {
    saved = localStorage.getItem(RAIL_KEY);
  } catch {
    // storage unavailable (private modes): use the default
  }
  show(saved === null ? matchMedia("(max-width: 1399px)").matches : saved === "collapsed");
  return elem;
}

/** Whether `target` takes typed text: a text field, or editable content. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return target.isContentEditable || target.matches("input, textarea, select");
}

/**
 * Return an app's icon for the rail, from the URL of its SVG: the
 * SVG is a mask, filled with the rail's text color, so the icon
 * takes the rail's colors, for hover and the current app too.
 * With no URL, a plain app icon.
 */
function appIcon(url: string | undefined): Element {
  if (url === undefined) {
    return icon("app-window");
  }
  const elem = html`<span class="shell-rail-icon"></span>`;
  elem.style.setProperty("--app-icon", `url("${url}")`);
  return elem;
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
