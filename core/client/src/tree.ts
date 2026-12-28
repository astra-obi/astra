// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { html } from "./dom.ts";
import { icon } from "./icon.ts";

//////////////////////////////////////////////////////////////////////////
// Tree
//////////////////////////////////////////////////////////////////////////

/**
 * An expandable tree, for a sidebar, that works like a file
 * tree: from the keyboard, and with screen readers, which
 * read each item's name, level, and whether it is open. One
 * item can be selected. Give it items, each with its
 * children, then return its `elem` from an app's `sidebar()`:
 *
 *     const tree = new Tree([
 *       { id: "sp.2", label: "Floor 1", children: [
 *         { id: "sp.5", label: "Room 101", children: [] },
 *       ] },
 *     ], { label: "Spaces" });
 *     tree.select("sp.5");
 *     return tree.elem;
 *
 * How the items are organized is the caller's: by system, by
 * floor, by anything; give an item an `href` to make it a link
 * to its page. One item at a time is in the tab order, and the
 * keys move between items:
 *
 *   Down, Up      next, previous item shown
 *   Right         expand; if expanded, first child
 *   Left          collapse; if collapsed, parent
 *   Home, End     first, last item shown
 *   Enter, Space  follow its link; check or uncheck it; or
 *                 select it; a group with no link expands or
 *                 collapses
 *   a letter      next item whose label starts with what's typed
 *
 * A click on an item does the same, and on its chevron expands
 * or collapses it. An item with an `href` is a link: following
 * it does not select it, so the caller selects the item for the
 * URL shown. An item's children are rendered the first time it
 * expands, so a large tree starts quickly.
 *
 * An item that is `checkable` has a checkbox: activating it
 * checks or unchecks it, rather than selecting it, and calls
 * `onCheck`. Any number may be checked, to pick several items,
 * such as points to chart.
 */
export class Tree {

//////////////////////////////////////////////////////////////////////////
// Construction
//////////////////////////////////////////////////////////////////////////

  /** Make the tree of `items`, with nothing selected. */
  constructor(items: readonly TreeItem[], opts: TreeOpts) {
    this.#items = items;
    this.#opts = opts;

    // index every item, with its parent and level
    const index = (list: readonly TreeItem[], parent: string | undefined, level: number) => {
      for (const item of list) {
        this.#nodes.set(item.id, { item, parent, level });
        index(item.children, item.id, level + 1);
      }
    };
    index(items, undefined, 1);
    for (const id of opts.expanded ?? []) {
      if ((this.#nodes.get(id)?.item.children.length ?? 0) > 0) {
        this.#expanded.add(id);
      }
    }
    for (const id of opts.checked ?? []) {
      if (this.#nodes.get(id)?.item.checkable) {
        this.#checked.add(id);
      }
    }

    // render the top level; the first item is the one in the
    // tab order until another is focused
    this.elem = html`
      <ul class="astra-tree" role="tree" aria-label="${opts.label}">
        ${items.map((item) => this.#renderItem(item))}
      </ul>`;
    this.#focusId = items[0]?.id;
    if (this.#focusId !== undefined) {
      this.#lis.get(this.#focusId)?.setAttribute("tabindex", "0");
    }
    this.elem.addEventListener("click", this.#onClick);
    this.elem.addEventListener("keydown", this.#onKeyDown);
  }

//////////////////////////////////////////////////////////////////////////
// Access
//////////////////////////////////////////////////////////////////////////

  /** The tree's element, a `ul`, for the caller to place. */
  readonly elem: HTMLElement;

  /** Id of the selected item, or `undefined` if none is. */
  get selected(): string | undefined {
    return this.#selectedId;
  }

  /**
   * Select item `id`, expanding its parents to show it, and
   * scroll it into view; or select nothing if `id` is undefined
   * or not in the tree. Does not call `onSelect`, and leaves the
   * keyboard focus where it is; if it is not in the tree, the
   * item becomes the one in the tab order.
   */
  select(id: string | undefined): void {
    if (this.#selectedId !== undefined) {
      this.#lis.get(this.#selectedId)?.removeAttribute("aria-selected");
    }
    this.#selectedId = undefined;
    if (id === undefined || !this.#nodes.has(id)) {
      return;
    }
    this.#reveal(id);
    const li = this.#lis.get(id);
    li?.setAttribute("aria-selected", "true");
    li?.querySelector(":scope > .astra-tree-row")?.scrollIntoView({ block: "nearest" });
    this.#selectedId = id;
    if (!this.elem.contains(document.activeElement)) {
      this.#setFocusId(id);
    }
  }

  /** Return true if item `id` is checked. */
  isChecked(id: string): boolean {
    return this.#checked.has(id);
  }

  /**
   * Check item `id`, or uncheck it if `checked` is false: if it
   * is checkable. Does not call `onCheck`.
   */
  check(id: string, checked = true): void {
    if (!this.#nodes.get(id)?.item.checkable) {
      return;
    }
    if (checked) {
      this.#checked.add(id);
    } else {
      this.#checked.delete(id);
    }
    this.#lis.get(id)?.setAttribute("aria-checked", String(checked));
  }

  /** Return true if item `id` is expanded. */
  isExpanded(id: string): boolean {
    return this.#expanded.has(id);
  }

  /**
   * Expand item `id`, or collapse it if `open` is false: if it
   * has children. Calls `onExpand` if that changes it.
   */
  expand(id: string, open = true): void {
    const node = this.#nodes.get(id);
    if (node === undefined || node.item.children.length === 0 || this.#expanded.has(id) === open) {
      return;
    }
    if (open) {
      this.#expanded.add(id);
    } else {
      this.#expanded.delete(id);
    }

    // show or hide its children, rendering them the first time
    const li = this.#lis.get(id);
    if (li !== undefined) {
      li.setAttribute("aria-expanded", String(open));
      let group = li.querySelector<HTMLElement>(":scope > ul");
      if (group === null && open) {
        group = this.#renderGroup(node.item);
        li.append(group);
      }
      if (group !== null) {
        group.hidden = !open;
      }
    }

    // focus inside what collapsed moves up to it
    if (!open && this.#focusId !== undefined && this.#isInside(this.#focusId, id)) {
      this.#setFocusId(id);
      if (this.elem.contains(document.activeElement)) {
        this.#lis.get(id)?.focus();
      }
    }
    this.#opts.onExpand?.(this.#expanded);
  }

//////////////////////////////////////////////////////////////////////////
// Render
//////////////////////////////////////////////////////////////////////////

  /** Return the `li` for `item`, with its children if expanded. */
  #renderItem(item: TreeItem): HTMLLIElement {
    const node = this.#nodes.get(item.id)!;
    const parent = item.children.length > 0;
    const open = this.#expanded.has(item.id);
    const toggle = html`<span class="astra-tree-toggle" aria-hidden="true">${parent && icon("chevron-right")}</span>`;
    const label = item.href === undefined
      ? html`<span class="astra-tree-label" title="${item.label}">${item.label}</span>`
      : html`<a class="astra-tree-label" href="${item.href}" tabindex="-1" title="${item.label}">${item.label}</a>`;
    const checked = item.checkable === true && String(this.#checked.has(item.id));
    const note = item.note ?? (item.group === true ? String(item.children.length) : undefined);
    const li = html`
      <li role="treeitem" tabindex="-1" aria-level="${node.level}"
          aria-expanded="${parent && String(open)}" aria-checked="${checked}" data-id="${item.id}">
        <div class="astra-tree-row" style="--astra-tree-level: ${node.level}">
          ${toggle}
          ${item.checkable && html`<span class="astra-tree-check" aria-hidden="true">${icon("check")}</span>`}
          ${item.icon !== undefined && icon(item.icon)}
          ${label}
          ${note !== undefined && html`<span class="astra-tree-count">${note}</span>`}
        </div>
      </li>` as HTMLLIElement;
    if (item.group) {
      li.classList.add("astra-tree-group");
    }
    if (open) {
      li.append(this.#renderGroup(item));
    }
    this.#lis.set(item.id, li);
    return li;
  }

  /** Return the `ul` of `item`'s children. */
  #renderGroup(item: TreeItem): HTMLElement {
    return html`<ul role="group">${item.children.map((c) => this.#renderItem(c))}</ul>`;
  }

//////////////////////////////////////////////////////////////////////////
// Events
//////////////////////////////////////////////////////////////////////////

  /**
   * Expand or collapse on a chevron; leave a link to the browser
   * and the router; else activate the item.
   */
  #onClick = (e: MouseEvent): void => {
    const target = e.target instanceof Element ? e.target : null;
    const li = target?.closest<HTMLLIElement>("[role=treeitem]");
    const id = li?.dataset.id;
    if (id === undefined) {
      return;
    }
    this.#setFocusId(id);
    li!.focus({ preventScroll: true });
    if (target!.closest(".astra-tree-toggle") !== null) {
      this.expand(id, !this.#expanded.has(id));
    } else if (target!.closest("a") === null) {
      this.#activate(id);
    }
  };

  /** Move, expand, collapse, or select by the key; see the class doc. */
  #onKeyDown = (e: KeyboardEvent): void => {
    const id = this.#focusId;
    if (id === undefined || e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }
    const node = this.#nodes.get(id)!;
    const shown = this.#shownIds();
    const at = shown.indexOf(id);
    switch (e.key) {
      case "ArrowDown":
        this.#focus(shown[Math.min(at + 1, shown.length - 1)]);
        break;
      case "ArrowUp":
        this.#focus(shown[Math.max(at - 1, 0)]);
        break;
      case "ArrowRight":
        if (node.item.children.length === 0) {
          break;
        }
        if (this.#expanded.has(id)) {
          this.#focus(node.item.children[0].id);
        } else {
          this.expand(id);
        }
        break;
      case "ArrowLeft":
        if (this.#expanded.has(id)) {
          this.expand(id, false);
        } else if (node.parent !== undefined) {
          this.#focus(node.parent);
        }
        break;
      case "Home":
        this.#focus(shown[0]);
        break;
      case "End":
        this.#focus(shown[shown.length - 1]);
        break;
      case "Enter":
        this.#activate(id);
        break;
      case " ":
        if (this.#typed === "") {
          this.#activate(id);
        } else {
          this.#typeAhead(e.key, shown, at);
        }
        break;
      default:
        if (e.key.length !== 1) {
          return;
        }
        this.#typeAhead(e.key, shown, at);
    }
    e.preventDefault();
  };

  /**
   * Expand or collapse item `id` if it is a group with no link;
   * else follow its link; check or uncheck it, unless `onCheck`
   * refuses; or select it, calling `onSelect`. With no
   * `onSelect`, an item with children expands or collapses
   * instead.
   */
  #activate(id: string): void {
    const item = this.#nodes.get(id)!.item;
    if (item.group && item.href === undefined) {
      this.expand(id, !this.#expanded.has(id));
    } else if (item.checkable) {
      const checked = !this.#checked.has(id);
      if (this.#opts.onCheck?.(item, checked) !== false) {
        this.check(id, checked);
      }
    } else if (item.href !== undefined) {
      this.#lis.get(id)?.querySelector<HTMLElement>(":scope > .astra-tree-row > a")?.click();
    } else if (this.#opts.onSelect === undefined) {
      this.expand(id, !this.#expanded.has(id));
    } else if (this.#selectedId !== id) {
      this.select(id);
      this.#opts.onSelect?.(item);
    }
  }

  /**
   * Focus the next item shown after index `at` whose label
   * starts with what was typed: `char`, added to what was typed
   * just before. Stay if none does.
   */
  #typeAhead(char: string, shown: readonly string[], at: number): void {
    clearTimeout(this.#typedTimer);
    this.#typedTimer = setTimeout(() => (this.#typed = ""), TYPE_AHEAD_MS);
    this.#typed += char.toLowerCase();

    // a new search starts after the focused item; a longer one
    // may still match it
    const from = this.#typed.length === 1 ? at + 1 : at;
    for (let i = 0; i < shown.length; i++) {
      const id = shown[(from + i) % shown.length];
      if (this.#nodes.get(id)!.item.label.toLowerCase().startsWith(this.#typed)) {
        this.#focus(id);
        return;
      }
    }
  }

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

  /** Move the keyboard focus to item `id`, which is shown. */
  #focus(id: string): void {
    this.#setFocusId(id);
    this.#lis.get(id)?.focus();
  }

  /** Make item `id` the one in the tab order. */
  #setFocusId(id: string): void {
    if (this.#focusId !== undefined) {
      this.#lis.get(this.#focusId)?.setAttribute("tabindex", "-1");
    }
    this.#lis.get(id)?.setAttribute("tabindex", "0");
    this.#focusId = id;
  }

  /** Expand every item above item `id`, top down, so it shows. */
  #reveal(id: string): void {
    const above: string[] = [];
    for (let p = this.#nodes.get(id)?.parent; p !== undefined; p = this.#nodes.get(p)?.parent) {
      above.unshift(p);
    }
    for (const p of above) {
      this.expand(p);
    }
  }

  /** Whether item `id` is below item `above`. */
  #isInside(id: string, above: string): boolean {
    for (let p = this.#nodes.get(id)?.parent; p !== undefined; p = this.#nodes.get(p)?.parent) {
      if (p === above) {
        return true;
      }
    }
    return false;
  }

  /** Return the ids of the items shown, top to bottom. */
  #shownIds(): string[] {
    const ids: string[] = [];
    const walk = (list: readonly TreeItem[]) => {
      for (const item of list) {
        ids.push(item.id);
        if (this.#expanded.has(item.id)) {
          walk(item.children);
        }
      }
    };
    walk(this.#items);
    return ids;
  }

//////////////////////////////////////////////////////////////////////////
// Fields
//////////////////////////////////////////////////////////////////////////

  /** The top-level items. */
  readonly #items: readonly TreeItem[];

  /** The options the tree was made with. */
  readonly #opts: TreeOpts;

  /** Every item, by id, with its parent and level. */
  readonly #nodes = new Map<string, TreeNode>();

  /** The `li` of each item rendered so far, by id. */
  readonly #lis = new Map<string, HTMLLIElement>();

  /** Ids of the expanded items. */
  readonly #expanded = new Set<string>();

  /** Ids of the checked items. */
  readonly #checked = new Set<string>();

  /** Id of the item in the tab order, or `undefined` if none. */
  #focusId: string | undefined;

  /** Id of the selected item, or `undefined` if none. */
  #selectedId: string | undefined;

  /** What was typed for type-ahead, lowercased. */
  #typed = "";

  /** Timer that clears `#typed` after a pause in typing. */
  #typedTimer: ReturnType<typeof setTimeout> | undefined;
}

//////////////////////////////////////////////////////////////////////////
// TreeItem
//////////////////////////////////////////////////////////////////////////

/** An item in a {@link Tree}. */
export interface TreeItem {
  /** Id of the item, unique in its tree. */
  id: string;

  /** Text shown for the item. */
  label: string;

  /**
   * Whether the item groups others, so it shows their count,
   * unless it has a `note`, and a click expands or collapses
   * it; or with an `href`, follows its link, as for a group
   * with a page of its own, and only its chevron expands it.
   */
  group?: boolean;

  /**
   * Text shown at the end of its row, muted, such as "8 VAVs", or
   * `undefined` for none, or for a group, its count.
   */
  note?: string;

  /**
   * Whether the item has a checkbox, so activating it checks or
   * unchecks it; see `TreeOpts.onCheck`.
   */
  checkable?: boolean;

  /** URL the item links to, or `undefined` if it is no link. */
  href?: string;

  /**
   * Name of the icon shown before its label (see `icon()`), or
   * `undefined` for none.
   */
  icon?: string;

  /** Items under it, in order; empty for none. */
  children: TreeItem[];
}

//////////////////////////////////////////////////////////////////////////
// TreeOpts
//////////////////////////////////////////////////////////////////////////

/** Options for a {@link Tree}. */
export interface TreeOpts {
  /** Name of the tree, for screen readers. */
  label: string;

  /** Ids of the items expanded at the start. */
  expanded?: Iterable<string>;

  /**
   * Called with the ids of the expanded items each time one is
   * expanded or collapsed: to keep them for next time.
   */
  onExpand?: (expanded: ReadonlySet<string>) => void;

  /** Ids of the checkable items checked at the start. */
  checked?: Iterable<string>;

  /**
   * Called when the user checks or unchecks a checkable item,
   * with whether it is now checked: before it changes, so return
   * false to leave it as it was.
   */
  onCheck?: (item: TreeItem, checked: boolean) => boolean | void;

  /**
   * Called with an item the user selects, other than a link. If
   * not given, items are not selected by the user: one with
   * children expands or collapses instead.
   */
  onSelect?: (item: TreeItem) => void;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** An item, with where it is in its tree. */
interface TreeNode {
  /** The item. */
  item: TreeItem;

  /** Id of its parent, or `undefined` at the top level. */
  parent: string | undefined;

  /** Its depth, 1 at the top level. */
  level: number;
}

/** How long a pause in typing ends a type-ahead search, in ms. */
const TYPE_AHEAD_MS = 500;
