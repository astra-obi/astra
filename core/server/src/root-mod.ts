// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra root mod:
//
//   static   GET /static/{path}            Static assets: client JS and CSS, shared, brand;
//                                          an ext's files under /static/ext/{id}
//   auth     GET|POST /auth/{name}         Signing in and out (see auth.ts)
//   home     GET /                         Redirects to the project's pages
//   pages    GET /proj/{proj}/...          HTML pages; each app's under /proj/{proj}/app/{id}
//   data     GET /data/proj/{proj}         The project, as JSON, with its
//                                          source maps, so its points
//            GET /data/proj/{proj}/values?source_id={id}
//                                          Their current values
//            GET /data/type-defs           The type defs, the same for every project
//
//   each ext's routes: data (GET) under /data/proj/{proj}/ext/{id},
//   action (POST) under /action/proj/{proj}/ext/{id}
//
// A {proj} that is not the dx's project is a 404. The project
// and type defs come from the cache (proj-cache.ts); while they
// cannot be read, their routes answer 503, with a body saying
// so: { "error": "proj-unavailable" }.
//
// A browser asking for a page (GET, accepting text/html) gets an HTML page
// for a 404, a 503, or a failure (500): the same Not found,
// Unavailable, and Error pages the client shows (error-page.ts).
// Anything else gets the bare status.
//

import { readdir, stat } from "node:fs/promises";
import { dirname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { can, isRouteAccess, routeAccesses } from "./access.ts";
import type { Astrad } from "./astrad.ts";
import { type Auth, signinUrl } from "./auth.ts";
import type { Ext } from "./ext.ts";
import type { ExtServerContext } from "./ext-server-context.ts";
import { HttpMod } from "./http-mod.ts";
import type { HttpRoute, HttpRouteArgs, HttpRouteHandler } from "./http-route.ts";
import type { Log } from "./log.ts";
import { type ProjCache, ProjUnavailableError } from "./proj-cache.ts";
import { staticRouteHandler } from "./static-handler.ts";
import type { User } from "./user.ts";

// look up static resource dirs
const clientJsDir    = dirname(fileURLToPath(import.meta.resolve("@astra-obi/client/internal/astra-ui")));
const clientCssDir   = join(clientJsDir, "..", "css");
const clientBrandDir = join(clientJsDir, "..", "brand");
const sharedDir      = dirname(fileURLToPath(import.meta.resolve("@astra-obi/shared/proj")));

/** The root mod httpd serves: Astra's routes. */
export class RootMod extends HttpMod {
  constructor(astrad: Astrad, auth: Auth) {
    // the index page, built for each request's user: who is signed in, and
    // the exts they can read
    const index = async (req: Request) => {
      const user = await auth.currentUser(req);
      return user === undefined ? redirect(signinUrl(pathOf(req))) : htmlResponse(await indexHtml(astrad, user));
    };

    // the home page: on to the project's pages, where the client shows the first app
    const { projs } = astrad.cx;
    const home = orUnavailable(async () => redirect(`/proj/${(await projs.proj()).meta.id}`));

    // `handler`, for the project in the URL only: any other is a 404
    const inProj = projCheck(projs);

    super([
      // public endpoints
      { method: "GET", path: "/static/brand/*", access: "public", handler: staticRouteHandler(clientBrandDir) },
      ...auth.routes(),

      //
      // NOTE: all remaining routes require a valid user sesssion
      //

      // static resources
      { method: "GET", path: "/static/css/*",    access: "user", handler: staticRouteHandler(clientCssDir) },
      { method: "GET", path: "/static/js/*",     access: "user", handler: staticRouteHandler(clientJsDir)  },
      { method: "GET", path: "/static/shared/*", access: "user", handler: staticRouteHandler(sharedDir)    },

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
      { method: "GET", path: "/",             access: "user", page: true, handler: home },
      { method: "GET", path: "/proj/{proj}",  access: "user", page: true, handler: inProj(index) },
      ...astrad.exts
        .filter((ext) => ext.clientJs !== undefined)
        .flatMap((ext) => [`/proj/{proj}/app/${ext.id}`, `/proj/{proj}/app/${ext.id}/*`].map((path) => ({
          method: "GET" as const,
          path,
          access: "read" as const,
          app: ext.id,
          page: true,
          handler: inProj(index),
        }))),

      // data
      { method: "GET", path: "/data/proj/{proj}",        access: "read", handler: inProj(async () => Response.json(await projs.proj())) },
      { method: "GET", path: "/data/proj/{proj}/values", access: "read", handler: inProj(bySource((id) => astrad.cx.dx.values(id))) },
      { method: "GET", path: "/data/type-defs",          access: "read", handler: orUnavailable(async () => Response.json(await projs.types())) },

      // exts
      ...astrad.exts.flatMap((ext) => extRoutes(ext, projs, astrad.cx.log).map((route) => ({ ...route, handler: inProj(route.handler) }))),
    ], {
      currentUser: (req) => auth.currentUser(req),
      // a page refused: signed out, go sign in and come back; else, say so
      refusedPage: (req, status) => status === 401 ? redirect(signinUrl(pathOf(req))) : htmlResponse(noAccessHtml(), 403),
    });
  }

  /**
   * Service `req` by Astra's routes; for a browser asking for a page, a 404
   * is the Not found page, and a failure the Error page.
   */
  override async service(req: Request): Promise<Response> {
    if (!wantsPage(req)) {
      return super.service(req);
    }
    let res: Response;
    try {
      res = await super.service(req);
    } catch (err) {
      console.error(err);
      return htmlResponse(errorHtml(), 500);
    }
    if (res.status === 404) {
      return htmlResponse(notFoundHtml(), 404);
    }
    if (res.status === 503) {
      const page = htmlResponse(unavailableHtml(pathOf(req)), 503);
      page.headers.set("retry-after", res.headers.get("retry-after") ?? String(RETRY_AFTER));
      return page;
    }
    return res;
  }
}

/** Return whether `req` is a browser asking for a page: a GET (or HEAD) accepting HTML. */
function wantsPage(req: Request): boolean {
  return (req.method === "GET" || req.method === "HEAD") && (req.headers.get("accept") ?? "").includes("text/html");
}

/**
 * An ext's routes, at their full paths: data, a GET under
 * /data/proj/{proj}/ext/{id}; action, a POST under
 * /action/proj/{proj}/ext/{id}. Each belongs to the ext's app, for
 * its access check, and its handler gets the request's ExtServerContext.
 */
function extRoutes(ext: Ext, projs: ProjCache, log: Log): HttpRoute[] {
  return ext.server.routes().map((route) => {
    if (!route.path.startsWith("/")) {
      throw new Error(`ext ${ext.id}: route path must start with "/": ${route.path}`);
    }
    if (route.kind !== "data" && route.kind !== "action") {
      throw new Error(`ext ${ext.id}: route ${route.path}: kind must be data or action`);
    }
    if (!isRouteAccess(route.access)) {
      throw new Error(`ext ${ext.id}: route ${route.path}: access must be one of ${routeAccesses.join(", ")}`);
    }
    return {
      method: route.kind === "data" ? "GET" : "POST",
      path: `/${route.kind}/proj/{proj}/ext/${ext.id}${route.path}`,
      access: route.access,
      app: ext.id,
      handler: (req, args) => route.handler(req, args, extContext(projs, log, args)),
    };
  });
}

/**
 * Return the context for a request to an ext's route: the log,
 * and the project the request's {proj} names.
 */
function extContext(projs: ProjCache, log: Log, args: HttpRouteArgs): ExtServerContext {
  const id = projId(args.proj);
  return {
    log,
    proj: async () => {
      const proj = await projs.get(id);
      if (proj === undefined) {
        throw new Error(`no project ${id}`);
      }
      return proj;
    },
  };
}

/**
 * Return a handler answering with what `read` returns, as JSON, for the
 * source named by the request's `source_id` query param; 400 without one.
 */
function bySource(read: (sourceId: string) => Promise<unknown>): HttpRouteHandler {
  return async (req) => {
    const id = new URL(req.url).searchParams.get("source_id");
    if (id === null || id === "") {
      return new Response("source_id required", { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    return Response.json(await read(id));
  };
}

/**
 * Return a wrapper that runs a route's handler only for the dx's project:
 * the route's {proj} must be its id, else the answer is a 404;
 * while the project cannot be read, a 503 (see orUnavailable).
 */
function projCheck(projs: ProjCache): (handler: HttpRouteHandler) => HttpRouteHandler {
  return (handler) => orUnavailable(async (req, args) => {
    const proj = await projs.get(projId(args.proj));
    return proj === undefined ? notFound() : handler(req, args);
  });
}

/**
 * Return `handler`, answering 503 if it throws
 * ProjUnavailableError: the project could not be read, so say
 * so, for the client to show.
 */
function orUnavailable(handler: HttpRouteHandler): HttpRouteHandler {
  return async (req, args) => {
    try {
      return await handler(req, args);
    } catch (err) {
      if (!(err instanceof ProjUnavailableError)) {
        throw err;
      }
      return Response.json({ error: "proj-unavailable" }, {
        status: 503,
        headers: { "retry-after": String(RETRY_AFTER) },
      });
    }
  };
}

/** How long, in seconds, a 503 says to wait before a retry. */
const RETRY_AFTER = 30;

/** Return the project id URL segment `s` names; NaN if none. */
function projId(s: string | undefined): number {
  return s !== undefined && /^[1-9]\d*$/.test(s) ? Number(s) : NaN;
}

/** Return a bare 404. */
function notFound(): Response {
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

// pages

/** Return the exts `user` can read, in astra.json order. */
function readableExts(astrad: Astrad, user: User): readonly Ext[] {
  return astrad.exts.filter((ext) => can(user, ext.id, "read"));
}

/**
 * The client context, as JSON for the client's ClientContext: only what the
 * client may see. Never the CoreContext itself: it holds the secrets. The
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
 *
 * Versioned URLs: everywhere in Astra a client file has one canonical URL,
 * "/static/js/dom.ts". Only here, in the head this writes, does it get its
 * version, from the file on disk at this request: "/static/js/dom.ts?v=...".
 * A changed file is then a new URL, which no browser has cached, so it is
 * always fetched. The head's tags carry it: stylesheets and module preloads
 * by their href, and every module by the import map, which browsers apply
 * to each import ("./router.ts", "@astra-obi/client/dom", or an ext's
 * client module, imported by its canonical URL). Nothing outside the head
 * needs a version: what else asks for a static file uses the canonical URL,
 * and is checked by its ETag (see static-handler.ts).
 */
async function indexHtml(astrad: Astrad, user: User): Promise<string> {
  const exts = readableExts(astrad, user);

  // every client file the page may load: its canonical URL, and that with its version
  const urls = new Map([
    ...await versionedUrls(clientJsDir, "/static/js/"),
    ...await versionedUrls(clientCssDir, "/static/css/"),
    ...await versionedUrls(sharedDir, "/static/shared/"),
    ...(await Promise.all(exts
      .filter((ext) => ext.clientJs !== undefined)
      .map((ext) => versionedUrls(clientDir(ext), `/static/ext/${ext.id}/`)))).flatMap((m) => [...m]),
  ]);
  const v: Versioned = (url) => urls.get(url) ?? url;

  // the import map: the client and shared packages by name, then
  // every module by its canonical URL
  const modules = [...urls].filter(([url]) => /\.(ts|js)$/.test(url));
  const byName = (pkg: string, base: string) => modules
    .filter(([url]) => url.startsWith(base) && /^[^/]+\.ts$/.test(url.slice(base.length)))
    .map(([url, versioned]) => [`${pkg}/${url.slice(base.length, -3)}`, versioned]);
  const imports = Object.fromEntries([
    ...byName("@astra-obi/client", "/static/js/"),
    ...byName("@astra-obi/shared", "/static/shared/"),
    ...modules,
  ]);

  const preloads = exts
    .flatMap((ext) => ext.clientJs === undefined ? [] : [clientUrl(ext, ext.clientJs)])
    .map((url) => `\n  <link rel="modulepreload" href="${attr(v(url))}">`)
    .join("");
  const styles = exts
    .flatMap((ext) => ext.clientCss.map((file) => clientUrl(ext, file)))
    .map((url) => `\n  <link rel="stylesheet" href="${attr(v(url))}">`)
    .join("");
  return page("Astra", coreCss, `
  <!-- boot: the import map, the client context, then the client: imported, so the import map versions it too -->
  <script type="importmap">${scriptJson({ imports })}</script>
  <script type="application/json" id="astra-client-context">${scriptJson(clientContext(astrad, user))}</script>
  <script type="module">import "/static/js/astra-ui.ts";</script>${preloads}${styles}`, "", v);
}

/** Return `url` with its file's version, if it has one: "/static/js/dom.ts?v=...". */
type Versioned = (url: string) => string;

/** Astra's own stylesheets, by canonical URL, in order. */
const coreCss = ["/static/css/tokens.css", "/static/css/shell.css"];

/**
 * Return an HTML page titled `title`, with the stylesheets at the URLs `css`,
 * and `head`, in its head; `v` versions the stylesheet URLs.
 */
function page(title: string, css: string[], head: string, body = "", v: Versioned = (url) => url): string {
  const links = css.map((url) => `\n  <link rel="stylesheet" href="${attr(v(url))}">`).join("");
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
  return messageHtml("403", "No access", "You do not have access to this page. Ask your admin if you need it.");
}

/** Return the Not found page: the same as the client's (error-page.ts). */
function notFoundHtml(): string {
  return messageHtml("404", "Page not found",
    "There is no page at this address. The link may be wrong, or the page may have moved.");
}

/**
 * Return the Unavailable page, for a page of a project that
 * cannot be read now: the same as the client's (error-page.ts),
 * offering to try `path` again.
 */
function unavailableHtml(path: string): string {
  return messageHtml("503", "Project data unavailable",
    "The project's data cannot be read right now. Try again in a minute, and if it keeps happening, tell your admin.",
    { href: path, label: "Try again" });
}

/**
 * Return the Error page for a page the server failed: the same as the
 * client's (error-page.ts), but with no details, which stay in the log.
 */
function errorHtml(): string {
  return messageHtml("500", "Something went wrong",
    "The server could not finish this request. Try again, and if it keeps happening, tell your admin.");
}

/**
 * Return a message page: a big `code`, a heading, a line of
 * text, and a link: home, unless `action` says.
 */
function messageHtml(code: string, title: string, text: string, action = { href: "/", label: "Go home" }): string {
  return page(`${title} - Astra`, coreCss, "", `
  <main class="shell-content">
    <div class="astra-error">
      <p class="astra-error-code">${code}</p>
      <h1>${title}</h1>
      <p>${text}</p>
      <a class="astra-error-action" href="${attr(action.href)}">${action.label}</a>
    </div>
  </main>
`);
}

/**
 * Return the versioned URL of each file under `dir`, served at `baseUrl`
 * (ending in "/"), by its canonical URL: "/static/js/dom.ts" to
 * "/static/js/dom.ts?v=1k2-mxhu4f". The version is the file's size and
 * modification time, so it changes whenever the file does. Dotfiles are left
 * out, as they are not served.
 */
async function versionedUrls(dir: string, baseUrl: string): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  await Promise.all(entries.map(async (e) => {
    const file = join(e.parentPath, e.name);
    const path = relative(dir, file).split(sep);
    if (!e.isFile() || path.some((s) => s.startsWith("."))) {
      return;
    }
    const st = await stat(file);
    const url = baseUrl + path.map(encodeURIComponent).join("/");
    urls.set(url, `${url}?v=${st.size.toString(36)}-${Math.trunc(st.mtimeMs).toString(36)}`);
  }));
  return urls;
}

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
