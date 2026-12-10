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
import { dirname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { can, isRouteAccess, routeAccesses } from "./access.ts";
import type { Astrad } from "./astrad.ts";
import { type Auth, signinUrl } from "./auth.ts";
import type { Ext } from "./ext.ts";
import { HttpMod } from "./http-mod.ts";
import type { HttpRoute } from "./http-route.ts";
import { staticRouteHandler } from "./static-handler.ts";
import type { User } from "./user.ts";

// look up static resource dirs
const clientJsDir    = dirname(fileURLToPath(import.meta.resolve("@astra-obi/client/astra-ui")));
const clientCssDir   = join(clientJsDir, "..", "css");
const clientBrandDir = join(clientJsDir, "..", "brand");

/** The root mod httpd serves: Astra's routes. */
export class RootMod extends HttpMod {
  constructor(astrad: Astrad, auth: Auth) {
    // the index page, built for each request's user: who is signed in, and
    // the exts they can read
    const index = async (req: Request) => {
      const user = await auth.currentUser(req);
      return user === undefined ? redirect(signinUrl(pathOf(req))) : htmlResponse(indexHtml(astrad, user));
    };

    super([
      // public endpoints
      { method: "GET", path: "/static/brand/*", access: "public", handler: staticRouteHandler(clientBrandDir) },
      ...auth.routes(),

      //
      // NOTE: all remaining routes require a valid user sesssion
      //

      // static resources
      { method: "GET", path: "/static/css/*", access: "user", handler: staticRouteHandler(clientCssDir) },
      { method: "GET", path: "/static/js/*",  access: "user", handler: staticRouteHandler(clientJsDir)  },

      // ext resources (client-side only)
      ...astrad.exts
        .filter((ext) => ext.clientJs !== undefined)
        .map((ext) => ({
          method: "GET" as const,
          path: `/static/ext/${ext.id}/*`,
          access: "read" as const,
          app: ext.id,
          handler: staticRouteHandler(clientDir(ext)),
        })),

      // pages
      { method: "GET", path: "/", access: "user", page: true, handler: index },
      ...astrad.exts
        .filter((ext) => ext.clientJs !== undefined)
        .flatMap((ext) => [`/app/${ext.id}`, `/app/${ext.id}/*`].map((path) => ({
          method: "GET" as const,
          path,
          access: "read" as const,
          app: ext.id,
          page: true,
          handler: index,
        }))),

      // data
      { method: "GET", path: "/data/proj", access: "read", handler: async () => Response.json(await astrad.cx.dx.proj()) },

      // actions
      // TODO FIXIT

      // exts
      ...astrad.exts.flatMap(extRoutes),
    ], {
      currentUser: (req) => auth.currentUser(req),
      // a page refused: signed out, go sign in and come back; else, say so
      refusedPage: (req, status) => status === 401 ? redirect(signinUrl(pathOf(req))) : htmlResponse(noAccessHtml(), 403),
    });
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

/** Return the exts `user` can read, in astra.json order. */
function readableExts(astrad: Astrad, user: User): readonly Ext[] {
  return astrad.exts.filter((ext) => can(user, ext.id, "read"));
}

/**
 * The client context, as JSON for the client's ClientContext: only what the
 * client may see. Never the ServerContext itself: it holds the secrets. The
 * exts are only those `user` can read, so the client loads no others, and
 * needs no access rules of its own.
 */
function clientContext(astrad: Astrad, user: User) {
  return {
    version: astrad.cx.version,
    user: { username: user.username, name: user.name, admin: user.admin },
    exts: readableExts(astrad, user).map((ext) => ({
      id: ext.id,
      name: ext.name,
      version: ext.version,
      clientJs: ext.clientJs === undefined ? undefined : clientUrl(ext, ext.clientJs),
    })),
  };
}

/**
 * Return the URL of one of an ext's client files: `file` is relative to the
 * ext's folder, and inside its client folder (loadExt checks).
 */
function clientUrl(ext: Ext, file: string): string {
  const path = relative(dirname(normalize(ext.clientJs ?? ".")), normalize(file));
  return `/static/ext/${ext.id}/${path.split(/[\\/]/).map(encodeURIComponent).join("/")}`;
}

/** Return the folder holding an ext's client module: the only part of the ext served to browsers. */
function clientDir(ext: Ext): string {
  return join(ext.dir, dirname(ext.clientJs ?? "."));
}

/**
 * Return the page that loads the client, with its import map and client
 * context, for `user`; and the stylesheets and modules of the exts `user`
 * can read, so the browser loads them all at once.
 */
function indexHtml(astrad: Astrad, user: User): string {
  const exts = readableExts(astrad, user);
  const preloads = exts
    .flatMap((ext) => ext.clientJs === undefined ? [] : [clientUrl(ext, ext.clientJs)])
    .map((url) => `\n  <link rel="modulepreload" href="${attr(url)}">`)
    .join("");
  const styles = exts
    .flatMap((ext) => ext.clientCss.map((file) => clientUrl(ext, file)))
    .map((url) => `\n  <link rel="stylesheet" href="${attr(url)}">`)
    .join("");
  return page("Astra", ["tokens.css", "shell.css"], `
  <!-- boot: the import map, then the client context -->
  <script type="importmap">${scriptJson({ imports: clientImports })}</script>
  <script type="application/json" id="astra-client-context">${scriptJson(clientContext(astrad, user))}</script>
  <script type="module" src="/static/js/astra-ui.ts"></script>${preloads}${styles}`);
}

/** Return an HTML page titled `title`, with the stylesheets `css` and `head` in its head. */
function page(title: string, css: string[], head: string, body = ""): string {
  const links = css.map((f) => `\n  <link rel="stylesheet" href="/static/css/${f}">`).join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <link rel="icon" type="image/png" href="/static/brand/astra-icon.png">
  <script>
    // apply the saved color scheme before the first paint, so it never flashes
    try {
      const s = localStorage.getItem("astra.color-scheme");
      if (s === "light" || s === "dark") document.documentElement.dataset.colorScheme = s;
    } catch {}
  </script>${links}${head}
</head>
<body>${body}</body>
</html>
`;
}

/** Return the page for a page someone signed in cannot read. */
function noAccessHtml(): string {
  return page("No access - Astra", ["tokens.css", "shell.css"], "", `
  <main class="shell-content">
    <p>You do not have access to this page.</p>
    <p><a href="/">Go to Astra</a></p>
  </main>
`);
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

/** Return a redirect to `location`, on this site. */
function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { location, "cache-control": "no-store" } });
}

/** Return the path and query `req` asked for. */
function pathOf(req: Request): string {
  const url = new URL(req.url);
  return url.pathname + url.search;
}

/** Return `html` as a response, never cached: it differs by who is signed in. */
function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
