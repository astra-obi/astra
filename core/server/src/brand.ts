// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { BrandArt, BrandConfig } from "./config.ts";
import type { HttpRoute } from "./http-route.ts";
import { fileRouteHandler } from "./static-handler.ts";

//////////////////////////////////////////////////////////////////////////
// Brand
//////////////////////////////////////////////////////////////////////////

/**
 * The name and artwork that mark every page: a deployment's,
 * from astra.json's `brand`, with Astra's own for what it leaves
 * out. Each image is served at its own public URL under
 * /static/brand, named for its part, such as
 * "/static/brand/logo-light.svg", so a page needs no other way
 * to know whose it is, and nothing else in the deployment's
 * folder is served.
 */
export class Brand {

  /**
   * Return the brand `config` sets, or Astra's own if
   * undefined. The sign-in logo is `logo`, if the brand sets no
   * `signin`; the favicon, its light `mark`, if it sets no
   * `favicon`.
   */
  static of(config?: BrandConfig): Brand {
    const files = {
      logo: config?.logo ?? ASTRA.logo,
      mark: config?.mark ?? ASTRA.mark,
      signin: config?.signin ?? config?.logo ?? ASTRA.signin,
      favicon: config?.favicon ?? config?.mark?.light ?? ASTRA.favicon,
    };
    return new Brand(config?.name ?? "Astra", files);
  }

  /** Ctor: use Brand.of. */
  private constructor(name: string, files: { logo: BrandArt; mark: BrandArt; signin: BrandArt; favicon: string }) {
    this.name = name;
    this.logo = this.#serve("logo", files.logo);
    this.mark = this.#serve("mark", files.mark);
    this.signin = this.#serve("signin", files.signin);
    this.favicon = this.#serveFile("favicon", files.favicon);
  }

  /** Name, in each page's title: "Astra", or "Kestrel". */
  readonly name: string;

  /** URLs of the logo, at the top of the apps bar. */
  readonly logo: BrandUrls;

  /** URLs of the square mark, in the collapsed apps bar. */
  readonly mark: BrandUrls;

  /** URLs of the logo on the sign-in page. */
  readonly signin: BrandUrls;

  /** URL of the browser tab icon. */
  readonly favicon: string;

  /** Return the favicon's link, for the head of every page. */
  faviconLink(): string {
    return `<link rel="icon" href="${this.favicon}">`;
  }

  /**
   * Return the routes serving the brand's images: public, as
   * the sign-in page shows them.
   */
  routes(): HttpRoute[] {
    return [...this.#files].map(([url, file]) => ({
      method: "GET" as const,
      path: url,
      access: "public" as const,
      handler: fileRouteHandler(file),
    }));
  }

  /** Serve `art`, as part `part`; return its URLs. */
  #serve(part: string, art: BrandArt): BrandUrls {
    return { light: this.#serveFile(`${part}-light`, art.light), dark: this.#serveFile(`${part}-dark`, art.dark) };
  }

  /** Serve `file`, a full path, as `name`; return its URL. */
  #serveFile(name: string, file: string): string {
    const url = `/static/brand/${name}${extname(file).toLowerCase()}`;
    this.#files.set(url, file);
    return url;
  }

  /** The file served at each URL, a full path, by URL. */
  readonly #files = new Map<string, string>();
}

/** URLs of an image for the light and the dark color schemes. */
export interface BrandUrls {
  /** URL of the image for the light scheme. */
  light: string;

  /** URL of the image for the dark scheme. */
  dark: string;
}

//////////////////////////////////////////////////////////////////////////
// Astra's brand
//////////////////////////////////////////////////////////////////////////

/** Folder of Astra's own brand images: the client's. */
const astraDir = join(dirname(fileURLToPath(import.meta.resolve("@astra-obi/client/internal/astra-ui"))), "..", "brand");

/** Return Astra's image `name`, light and dark. */
function astraArt(name: string, ext: string): BrandArt {
  return { light: join(astraDir, `${name}-light${ext}`), dark: join(astraDir, `${name}-dark${ext}`) };
}

/** Astra's own artwork, as full paths. */
const ASTRA = {
  logo: astraArt("astra-logo-shell", ".svg"),
  mark: astraArt("astra-mark-shell", ".svg"),
  signin: astraArt("astra-logo", ".png"),
  favicon: join(astraDir, "astra-favicon.svg"),
};
