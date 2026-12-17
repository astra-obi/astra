// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Error pages: what the router shows when a page is not found or fails
//
//   Not found     no such app or page, or a fetch answered 404
//   Unavailable   the project's data cannot be read now: a
//                 fetch answered 503 "proj-unavailable"
//   Error         a fetch answered with another error status
//                 (5xx), or the page threw in the browser
//
// The server renders the same markup for a full page load (root-mod.ts), so
// both look alike; shell.css styles them.
//

import { html } from "./dom.ts";
import { HttpError } from "./fetch-json.ts";

/** A page Astra shows itself: its title and content. */
export interface MessagePage {
  /** The page's title, for the browser tab. */
  readonly title: string;

  /** The page's content. */
  readonly body: Node[];
}

/** Return the page saying there is no page here. */
export function notFoundPage(): MessagePage {
  return messagePage("404", "Page not found",
    "There is no page at this address. The link may be wrong, or the page may have moved.");
}

/** Return the page saying the project data is unavailable. */
export function unavailablePage(): MessagePage {
  return messagePage("503", "Project data unavailable",
    "The project's data cannot be read right now. Try again in a minute, and if it keeps happening, tell your admin.",
    { href: location.pathname + location.search, label: "Try again" });
}

/**
 * Return the page for `err`, which a page threw or rejected with: the Not
 * found page for an HttpError 404, the Unavailable page for one
 * saying the project cannot be read, else the Error page, saying
 * whether the server or the browser failed, with the error's
 * message under Details.
 */
export function errorPage(err: unknown): MessagePage {
  if (err instanceof HttpError && err.status === 404) {
    return notFoundPage();
  }
  if (err instanceof HttpError && err.code === "proj-unavailable") {
    return unavailablePage();
  }
  const server = err instanceof HttpError;
  const page = messagePage(
    server ? String(err.status) : "Error",
    "Something went wrong",
    server
      ? "The server could not finish this request. Try again, and if it keeps happening, tell your admin."
      : "This page hit an error in your browser. Try reloading, and if it keeps happening, tell your admin.",
  );
  const message = err instanceof Error ? err.message : String(err);
  page.body[0].append(html`
    <details>
      <summary>Details</summary>
      <pre>${message}</pre>
    </details>`);
  return page;
}

/** Return the page shown while a page loads. */
export function loadingPage(): MessagePage {
  return { title: "Loading", body: [html`<p class="astra-loading">Loading...</p>`] };
}

/**
 * Return a message page: a big `code`, a heading, a line of
 * text, and a link: home, unless `action` says.
 */
function messagePage(
  code: string,
  title: string,
  text: string,
  action = { href: "/", label: "Go home" },
): MessagePage & { body: [HTMLElement] } {
  return {
    title,
    body: [html`
      <div class="astra-error">
        <p class="astra-error-code">${code}</p>
        <h1>${title}</h1>
        <p>${text}</p>
        <a class="astra-error-action" href="${action.href}">${action.label}</a>
      </div>`],
  };
}
