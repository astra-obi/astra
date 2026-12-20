// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Brand: the images that mark Astra's HTML pages, served from
// /static/brand (core/client/brand)
//

//////////////////////////////////////////////////////////////////////////
// Favicon
//////////////////////////////////////////////////////////////////////////

/**
 * The favicon links for the head of every HTML page: the mark
 * as SVG, lighter on a dark scheme, for browsers that show one;
 * a 32px PNG for those that do not; and a 180px PNG, on white,
 * for a home screen.
 */
export const faviconLinks = [
  `<link rel="icon" href="/static/brand/astra-favicon-32.png" sizes="32x32" type="image/png">`,
  `<link rel="icon" href="/static/brand/astra-favicon.svg" type="image/svg+xml">`,
  `<link rel="apple-touch-icon" href="/static/brand/astra-touch-icon.png">`,
].join("\n  ");
