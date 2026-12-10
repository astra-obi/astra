// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra root mod:
//
//   static   GET /static/{path}     Static assets; an ext's files under /static/ext/{id}
//   auth     GET|POST /auth/{name}  Signing in and out (see auth.ts)
//   pages    GET /{page}            HTML pages; each app's under /app/{id}
//   data     GET /data/{name}       JSON data
//   actions  POST /action/{name}    User actions
//
//   each ext's routes: GET under /data/ext/{id}, POST under /action/ext/{id}
//

import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isRouteAccess, routeAccesses } from "./access.ts";
import type { Astrad } from "./astrad.ts";
import type { Auth } from "./auth.ts";
import type { Ext } from "./ext.ts";
import { HttpMod } from "./http-mod.ts";
import type { HttpRoute } from "./http-route.ts";
import { staticRouteHandler } from "./static-handler.ts";

// look up static resource dirs
const clientJsDir    = dirname(fileURLToPath(import.meta.resolve("@astra-obi/client/astra-ui")));
const clientCssDir   = join(clientJsDir, "..", "css");
const clientBrandDir = join(clientJsDir, "..", "brand");

/** The root mod httpd serves: Astra's routes. */
export class RootMod extends HttpMod {
  constructor(astrad: Astrad, auth: Auth) {
    // the index page is built once: the exts do not change while Astra runs
    const html = indexHtml(astrad);
    super([
      // static resources
      { method: "GET", path: "/static/brand/*", access: "public", handler: staticRouteHandler(clientBrandDir) },
      { method: "GET", path: "/static/css/*",   access: "public", handler: staticRouteHandler(clientCssDir)   },
      { method: "GET", path: "/static/js/*",    access: "public", handler: staticRouteHandler(clientJsDir)    },
      ...astrad.exts.map((ext) => ({
        method: "GET" as const,
        path: `/static/ext/${ext.id}/*`,
        access: "public" as const,
        handler: staticRouteHandler(ext.dir),
      })),

      // pages
      // the index page is public: the client shows sign-in to someone signed out
      { method: "GET", path: "/", access: "public", handler: () => htmlResponse(html) },
      ...astrad.exts
        .filter((ext) => ext.client !== undefined)
        .flatMap((ext) => [`/app/${ext.id}`, `/app/${ext.id}/*`])
        .map((path) => ({ method: "GET" as const, path, access: "public" as const, handler: () => htmlResponse(html) })),

      // data
      { method: "GET", path: "/data/proj", access: "read", handler: async () => Response.json(await astrad.cx.dx.proj()) },

      // actions
      // TODO FIXIT

      // auth
      ...auth.routes(),

      // exts
      ...astrad.exts.flatMap(extRoutes),
    ], { currentUser: (req) => auth.currentUser(req) });
  }
}

/**
 * An ext's routes, at their full paths: GET under /data/ext/{id}, POST under
 * /action/ext/{id}. Each belongs to the ext's app, for its access check.
 */
function extRoutes(ext: Ext): HttpRoute[] {
  return ext.server.routes().map((route) => {
    if (!route.path.startsWith("/")) {
      throw new Error(`ext ${ext.id}: route path must start with "/": ${route.path}`);
    }
    if (!isRouteAccess(route.access)) {
      throw new Error(`ext ${ext.id}: route ${route.path}: access must be one of ${routeAccesses.join(", ")}`);
    }
    const base = route.method === "GET" ? "data" : "action";
    return { ...route, app: ext.id, path: `/${base}/ext/${ext.id}${route.path}` };
  });
}

// pages

/**
 * The client context, as JSON for the client's ClientContext: only what the
 * client may see. Never the ServerContext itself: it holds the secrets.
 */
function clientContext(astrad: Astrad) {
  return {
    version: astrad.cx.version,
    exts: astrad.exts.map((ext) => ({
      id: ext.id,
      name: ext.name,
      version: ext.version,
      client: clientUrl(ext),
    })),
  };
}

/** URL of an ext's client module, if it has a client side. */
function clientUrl(ext: Ext): string | undefined {
  return ext.client === undefined ? undefined : `/static/ext/${ext.id}/${ext.client}`;
}

/** The page that loads the client, with its import map and client context. */
function indexHtml(astrad: Astrad): string {
  const preloads = astrad.exts
    .map(clientUrl)
    .filter((url) => url !== undefined)
    .map((url) => `\n  <link rel="modulepreload" href="${attr(url)}">`)
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Astra</title>
  <link rel="icon" type="image/png" href="/static/brand/astra-icon.png">
  <script>
    // apply the saved color scheme before the first paint, so it never flashes
    try {
      const s = localStorage.getItem("astra.color-scheme");
      if (s === "light" || s === "dark") document.documentElement.dataset.colorScheme = s;
    } catch {}
  </script>
  <link rel="stylesheet" href="/static/css/tokens.css">
  <link rel="stylesheet" href="/static/css/shell.css">
  <!-- boot: the import map, then the client context -->
  <script type="importmap">${scriptJson({ imports: clientImports })}</script>
  <script type="application/json" id="astra-client-context">${scriptJson(clientContext(astrad))}</script>
  <script type="module" src="/static/js/astra-ui.ts"></script>${preloads}
</head>
<body></body>
</html>
`;
}

/**
 * The import map's entries for the client package, so an ext's client module
 * can import "@astra-obi/client/dom" and get /static/js/dom.ts.
 */
const clientImports: Record<string, string> = Object.fromEntries(
  readdirSync(clientJsDir)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => [`@astra-obi/client/${f.slice(0, -3)}`, `/static/js/${f}`]),
);

/** `value` as JSON safe inside a <script> tag: "<" escaped, so no "</script>" can end it. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

/** `s` escaped for an HTML attribute value in double quotes. */
function attr(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function htmlResponse(html: string): Response {
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
