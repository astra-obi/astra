// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// BrandInfo
//////////////////////////////////////////////////////////////////////////

/**
 * The name and artwork marking every page: a deployment's, from
 * astra.json's `brand`, or Astra's own (see the server's
 * brand.ts).
 */
export interface BrandInfo {

  /** Name, in each page's title: "Astra", or "Kestrel". */
  readonly name: string;

  /** URLs of the logo, at the top of the apps bar. */
  readonly logo: BrandUrls;

  /** URLs of the square mark, in the collapsed apps bar. */
  readonly mark: BrandUrls;
}

/** URLs of an image for the light and the dark color schemes. */
export interface BrandUrls {

  /** URL of the image for the light scheme. */
  readonly light: string;

  /** URL of the image for the dark scheme. */
  readonly dark: string;
}
