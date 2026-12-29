// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra root mod:
//
//   static   GET /static/{path}            Static assets: client JS and CSS, shared, brand;
//                                          an app's files under /static/app/{id}
//            GET /static/icons/{name}.svg  An icon (see icon-handler.ts)
//            GET /static/schematics/tiles.json
//                                          The tiles schematics are drawn with
//   auth     GET|POST /auth/{name}         Signing in and out (see auth.ts)
//   home     GET /                         Redirects to the first project's pages
//   pages    GET /proj/{proj}/...          HTML pages; each app's under /proj/{proj}/app/{id}
//   data     GET /data/projs               The projects: id, name, and city of each
//            GET /data/proj/{proj}         The project, as JSON, with its
//                                          source maps, so its points
//            GET /data/proj/{proj}/vals?source_ids={ids}...
//                                          Their current values (see valsQuery)
//            GET /data/proj/{proj}/trends?point_ids={ids}&start_date={day}...
//                                          Their trend data (see trendsQuery)
//            GET /data/proj/{proj}/findings?start_month={month}...
//                                          Its findings (see findingsQuery)
//            GET /data/type-defs           The type defs, the same for every project
//
//   each app's routes under /app/{id}/proj/{proj}
//
// Each project has its own dx, and a {proj} that none of them
// reads is a 404. Projects and type defs come from the project
// service (proj-service.ts); while they cannot be read, their
// routes answer 503, with a body saying so:
// { "error": "proj-unavailable" }.
//
// A browser asking for a page (GET, accepting text/html) gets an HTML page
// for a 404, a 503, or a failure (500): the same Not found,
// Unavailable, and Error pages the client shows (error-page.ts).
// Anything else gets the bare status.
//

import { readdir, stat } from "node:fs/promises";
import { dirname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { TrendAggregate, TrendInterval, TrendQuery } from "@astra-obi/shared/model";
import { can, isRouteAccess, routeAccesses } from "./access.ts";
import type { Astrad } from "./astrad.ts";
import { type Auth, signinUrl } from "./auth.ts";
import type { Brand } from "./brand.ts";
import { type Dx, DxRequestError } from "./dx.ts";
import type { AppDef } from "./app-def.ts";
import type { AppServerContext } from "./app-server-context.ts";
import { HttpMod } from "./http-mod.ts";
import type { HttpRoute, HttpRouteArgs, HttpRouteHandler } from "./http-route.ts";
import { iconRouteHandler } from "./icon-handler.ts";
import type { Log } from "./log.ts";
import { ProjUnavailableError } from "./proj-cache.ts";
import type { ProjService } from "./proj-service.ts";
import { fileRouteHandler, staticRouteHandler } from "./static-handler.ts";
import type { User } from "./user.ts";

// look up static resource dirs
const clientJsDir    = dirname(fileURLToPath(import.meta.resolve("@astra-obi/client/internal/astra-ui")));
const clientCssDir   = join(clientJsDir, "..", "css");
const clientFontsDir = join(clientJsDir, "..", "fonts");
const clientIconsDir = join(clientJsDir, "..", "icons");
const sharedDir      = dirname(fileURLToPath(import.meta.resolve("@astra-obi/shared/proj")));
const tilesFile      = join(clientJsDir, "..", "..", "schematics", "tiles.json");

/** The root mod httpd serves: Astra's routes. */
export class RootMod extends HttpMod {
  constructor(astrad: Astrad, auth: Auth) {
    // the index page, built for each request's user: who is signed in, and
    // the apps they can read
    const index = async (req: Request) => {
      const user = await auth.currentUser(req);
      return user === undefined ? redirect(signinUrl(pathOf(req))) : htmlResponse(await indexHtml(astrad, user));
    };

    // the home page: on to the first project's pages, where the
    // client shows the first app
    const { projs } = astrad.cx;
    const home = orUnavailable(async () => redirect(`/proj/${(await projs.first()).meta.id}`));

    // `handler`, for a project Astra serves only: else a 404
    const inProj = projCheck(projs);

    // the dx of the request's project, once inProj has found it
    const dxOf = (args: HttpRouteArgs) => projs.dx(projId(args.proj));

    super([
      // public endpoints
      ...astrad.brand.routes(),
      { method: "GET", path: "/static/fonts/*", access: "public", handler: staticRouteHandler(clientFontsDir) },
      ...auth.routes(),

      //
      // NOTE: all remaining routes require a valid user sesssion
      //

      // static resources
      { method: "GET", path: "/static/css/*",    access: "user", handler: staticRouteHandler(clientCssDir) },
      { method: "GET", path: "/static/js/*",     access: "user", handler: staticRouteHandler(clientJsDir)  },
      { method: "GET", path: "/static/shared/*", access: "user", handler: staticRouteHandler(sharedDir)    },
      { method: "GET", path: "/static/icons/*",  access: "user", handler: iconRouteHandler(clientIconsDir) },
      { method: "GET", path: "/static/schematics/tiles.json", access: "user", handler: fileRouteHandler(tilesFile) },

      // app resources (client-side only)
      ...astrad.apps
        .map((app) => ({
          method: "GET" as const,
          path: `/static/app/${app.id}/*`,
          access: "read" as const,
          app: app.id,
          handler: staticRouteHandler(clientDir(app)),
        })),

      // pages
      { method: "GET", path: "/",             access: "user", page: true, handler: home },
      { method: "GET", path: "/proj/{proj}",  access: "user", page: true, handler: inProj(index) },
      ...astrad.apps
        .flatMap((app) => [`/proj/{proj}/app/${app.id}`, `/proj/{proj}/app/${app.id}/*`].map((path) => ({
          method: "GET" as const,
          path,
          access: "read" as const,
          app: app.id,
          page: true,
          handler: inProj(index),
        }))),

      // data
      { method: "GET", path: "/data/projs",              access: "read", handler: projList(projs) },
      { method: "GET", path: "/data/proj/{proj}",        access: "read", handler: inProj(async (req, args) => Response.json(await projs.get(projId(args.proj)))) },
      { method: "GET", path: "/data/proj/{proj}/vals",   access: "read", handler: inProj(vals(dxOf)) },
      { method: "GET", path: "/data/proj/{proj}/trends", access: "read", handler: inProj(trends(dxOf)) },
      { method: "GET", path: "/data/proj/{proj}/findings", access: "read", handler: inProj(findings(dxOf)) },
      { method: "GET", path: "/data/type-defs",          access: "read", handler: orUnavailable(async () => Response.json(await projs.types())) },

      // apps
      ...astrad.apps.flatMap((app) => appRoutes(app, projs, astrad.cx.log).map((route) => ({ ...route, handler: inProj(route.handler) }))),
    ], {
      currentUser: (req) => auth.currentUser(req),
      // a page refused: signed out, go sign in and come back; else, say so
      refusedPage: (req, status) => status === 401 ? redirect(signinUrl(pathOf(req))) : htmlResponse(noAccessHtml(astrad.brand), 403),
    });
    this.#brand = astrad.brand;
  }

  /** The brand, for the pages the server answers with itself. */
  readonly #brand: Brand;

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
      return htmlResponse(errorHtml(this.#brand), 500);
    }
    if (res.status === 404) {
      return htmlResponse(notFoundHtml(this.#brand), 404);
    }
    if (res.status === 503) {
      const page = htmlResponse(unavailableHtml(this.#brand, pathOf(req)), 503);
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

/** The methods an app's route may have. */
const appMethods: readonly string[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/**
 * An app's routes, at their full paths, under
 * /app/{id}/proj/{proj}. Each belongs to the app, for
 * its access check, and its handler gets the request's AppServerContext.
 */
function appRoutes(app: AppDef, projs: ProjService, log: Log): HttpRoute[] {
  return app.server.routes().map((route) => {
    if (!route.path.startsWith("/")) {
      throw new Error(`app ${app.id}: route path must start with "/": ${route.path}`);
    }
    if (!appMethods.includes(route.method)) {
      throw new Error(`app ${app.id}: route ${route.path}: method must be one of ${appMethods.join(", ")}`);
    }
    if (!isRouteAccess(route.access)) {
      throw new Error(`app ${app.id}: route ${route.path}: access must be one of ${routeAccesses.join(", ")}`);
    }
    return {
      method: route.method,
      path: `/app/${app.id}/proj/{proj}${route.path}`,
      access: route.access,
      app: app.id,
      handler: (req, args) => route.handler(req, args, appContext(projs, log, args)),
    };
  });
}

/**
 * Return the context for a request to an app's route: the log,
 * and the project the request's {proj} names, with its data
 * read through its dx.
 */
function appContext(projs: ProjService, log: Log, args: HttpRouteArgs): AppServerContext {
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
    vals: (sourceIds, pointTypes) => projs.dx(id).vals(sourceIds, pointTypes),
    trends: (query) => projs.dx(id).trends(query),
  };
}

/**
 * Return a handler answering with the projects that can be
 * read, in order: the id, name, and city of each.
 */
function projList(projs: ProjService): HttpRouteHandler {
  return async () => {
    const list = await projs.list();
    return Response.json(list.map((p) => ({ id: p.meta.id, name: p.meta.name, city: p.meta.city })));
  };
}

/**
 * Return a handler answering the current values a request's
 * query asks for (see valsQuery), from its project's dx, which
 * `dxOf` returns: 400 if the query is bad.
 */
function vals(dxOf: (args: HttpRouteArgs) => Dx): HttpRouteHandler {
  return async (req, args) => {
    const query = valsQuery(new URL(req.url).searchParams);
    if (typeof query === "string") {
      return badRequest(query);
    }
    return Response.json(await dxOf(args).vals(query.sourceIds, query.pointTypes));
  };
}

/**
 * Return the sources, and point types, URL query `params` asks
 * for the current values of, or why it is bad:
 *
 *   source_ids    the sources, comma separated: "s.1,s.2"
 *   point_types   only points of these types, comma separated:
 *                 "zone_air_temp_sensor,zone_co2_sensor"; every
 *                 point if none
 */
export function valsQuery(params: URLSearchParams): { sourceIds: string[]; pointTypes?: string[] } | string {
  const list = (name: string) => (params.get(name) ?? "").split(",").filter((s) => s !== "");
  const sourceIds = list("source_ids");
  if (sourceIds.length === 0) {
    return "source_ids required";
  }
  const pointTypes = list("point_types");
  return pointTypes.length === 0 ? { sourceIds } : { sourceIds, pointTypes };
}

/**
 * Return a handler answering the trend data a request's query
 * asks for (see trendsQuery), from its project's dx, which
 * `dxOf` returns: 400 if the query is bad, or the dx refuses
 * it, saying why.
 */
function trends(dxOf: (args: HttpRouteArgs) => Dx): HttpRouteHandler {
  return async (req, args) => {
    const query = trendsQuery(new URL(req.url).searchParams);
    if (typeof query === "string") {
      return badRequest(query);
    }
    try {
      return Response.json(await dxOf(args).trends(query));
    } catch (err) {
      if (err instanceof DxRequestError) {
        return badRequest(err.message);
      }
      throw err;
    }
  };
}

/**
 * Return the TrendQuery in URL query `params`, or why it is bad:
 *
 *   point_ids    the points, comma separated: "s.1.2,s.1.3"
 *   start_date   the first day: "2026-12-17"
 *   end_date     the last day, inclusive; start_date if none
 *   interval     a TrendInterval; "auto" if none
 *   aggregate    a TrendAggregate; "auto" if none
 */
export function trendsQuery(params: URLSearchParams): TrendQuery | string {
  const pointIds = (params.get("point_ids") ?? "").split(",").filter((id) => id !== "");
  if (pointIds.length === 0) {
    return "point_ids required";
  }
  const startDate = params.get("start_date") ?? "";
  const endDate = params.get("end_date") ?? startDate;
  for (const [name, date] of [["start_date", startDate], ["end_date", endDate]]) {
    if (!isDate(date)) {
      return `${name} must be a day, such as "2026-12-17": ${JSON.stringify(date)}`;
    }
  }
  if (endDate < startDate) {
    return "end_date is before start_date";
  }
  const interval = params.get("interval") ?? "auto";
  if (!(INTERVALS as readonly string[]).includes(interval)) {
    return `interval must be one of ${INTERVALS.join(", ")}: ${JSON.stringify(interval)}`;
  }
  const aggregate = params.get("aggregate") ?? "auto";
  if (!(AGGREGATES as readonly string[]).includes(aggregate)) {
    return `aggregate must be one of ${AGGREGATES.join(", ")}: ${JSON.stringify(aggregate)}`;
  }
  return {
    pointIds,
    startDate,
    endDate,
    interval: interval as TrendInterval,
    aggregate: aggregate as TrendAggregate,
  };
}

/**
 * Return a handler answering the findings a request's query
 * asks for (see findingsQuery), from its project's dx, which
 * `dxOf` returns: 400 if the query is bad, or the dx refuses
 * it, saying why.
 */
function findings(dxOf: (args: HttpRouteArgs) => Dx): HttpRouteHandler {
  return async (req, args) => {
    const query = findingsQuery(new URL(req.url).searchParams);
    if (typeof query === "string") {
      return badRequest(query);
    }
    try {
      return Response.json(await dxOf(args).findings(query.startMonth, query.endMonth));
    } catch (err) {
      if (err instanceof DxRequestError) {
        return badRequest(err.message);
      }
      throw err;
    }
  };
}

/**
 * Return the months URL query `params` asks for findings of, or
 * why it is bad:
 *
 *   start_month   the first month: "2026-11"
 *   end_month     the last month, inclusive; start_month if none
 */
export function findingsQuery(params: URLSearchParams): { startMonth: string; endMonth: string } | string {
  const startMonth = params.get("start_month") ?? "";
  const endMonth = params.get("end_month") ?? startMonth;
  for (const [name, month] of [["start_month", startMonth], ["end_month", endMonth]]) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return `${name} must be a month, such as "2026-11": ${JSON.stringify(month)}`;
    }
  }
  if (endMonth < startMonth) {
    return "end_month is before start_month";
  }
  return { startMonth, endMonth };
}

/** The intervals and aggregates a TrendQuery may have. */
const INTERVALS: readonly TrendInterval[] = ["auto", "raw", "5min", "15min", "30min", "1hr", "1day", "1mo"];
const AGGREGATES: readonly TrendAggregate[] = ["auto", "mean", "sum", "min", "max", "diff"];

/** Whether `s` is a real day as "YYYY-MM-DD". */
function isDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return false;
  }
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(s);
}

/** Return a 400 response saying `why`. */
function badRequest(why: string): Response {
  return new Response(why, { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });
}

/**
 * Return a wrapper that runs a route's handler only for a
 * project Astra serves: the route's {proj} must be its id,
 * else the answer is a 404; while the project cannot be read,
 * a 503 (see orUnavailable).
 */
function projCheck(projs: ProjService): (handler: HttpRouteHandler) => HttpRouteHandler {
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

/** Return the apps `user` can read, in astra.json order. */
function readableApps(astrad: Astrad, user: User): readonly AppDef[] {
  return astrad.apps.filter((app) => can(user, app.id, "read"));
}

/**
 * The client context, as JSON for the client's Session: only what the
 * client may see. Never the CoreContext itself: it holds the secrets. The
 * apps are only those `user` can read, so the client loads no others, and
 * needs no access rules of its own.
 */
function clientContext(astrad: Astrad, user: User) {
  return {
    version: astrad.cx.version,
    user: { username: user.username, name: user.name, admin: user.admin },
    brand: { name: astrad.brand.name, logo: astrad.brand.logo, mark: astrad.brand.mark },
    apps: readableApps(astrad, user).map((app) => ({
      id: app.id,
      name: app.name,
      icon: app.icon === undefined ? undefined : clientUrl(app, app.icon),
      version: app.version,
      appJs: clientUrl(app, app.appJs),
    })),
  };
}

/**
 * Return the URL of one of an app's client files: `file` is relative to the
 * app's folder, and inside its client folder (loadApp checks).
 */
function clientUrl(app: AppDef, file: string): string {
  const path = relative(dirname(normalize(app.appJs)), normalize(file));
  return `/static/app/${app.id}/${path.split(/[\\/]/).map(encodeURIComponent).join("/")}`;
}

/** Return the folder holding an app's client module: the only part of the app served to browsers. */
function clientDir(app: AppDef): string {
  return join(app.dir, dirname(app.appJs));
}

/**
 * Return the page that loads the client, with its import map and client
 * context, for `user`; and the stylesheets and modules of the apps `user`
 * can read, so the browser loads them all at once.
 *
 * Versioned URLs: everywhere in Astra a client file has one canonical URL,
 * "/static/js/dom.ts". Only here, in the head this writes, does it get its
 * version, from the file on disk at this request: "/static/js/dom.ts?v=...".
 * A changed file is then a new URL, which no browser has cached, so it is
 * always fetched. The head's tags carry it: stylesheets and module preloads
 * by their href, and every module by the import map, which browsers apply
 * to each import ("./router.ts", "@astra-obi/client/dom", or an app's
 * client module, imported by its canonical URL). Nothing outside the head
 * needs a version: what else asks for a static file uses the canonical URL,
 * and is checked by its ETag (see static-handler.ts).
 */
async function indexHtml(astrad: Astrad, user: User): Promise<string> {
  const apps = readableApps(astrad, user);

  // every client file the page may load: its canonical URL, and that with its version
  const urls = new Map([
    ...await versionedUrls(clientJsDir, "/static/js/"),
    ...await versionedUrls(clientCssDir, "/static/css/"),
    ...await versionedUrls(sharedDir, "/static/shared/"),
    ...(await Promise.all(apps
      .map((app) => versionedUrls(clientDir(app), `/static/app/${app.id}/`)))).flatMap((m) => [...m]),
  ]);
  const v: Versioned = (url) => urls.get(url) ?? url;

  // the import map: the client and shared packages by name, then
  // every module by its canonical URL. The shared package's names
  // include "@astra-obi/shared/internal/tile", as its exports do.
  const modules = [...urls].filter(([url]) => /\.(ts|js)$/.test(url));
  const byName = (pkg: string, base: string, path: RegExp) => modules
    .filter(([url]) => url.startsWith(base) && path.test(url.slice(base.length)))
    .map(([url, versioned]) => [`${pkg}/${url.slice(base.length, -3)}`, versioned]);
  const imports = Object.fromEntries([
    ...byName("@astra-obi/client", "/static/js/", /^[^/]+\.ts$/),
    ...byName("@astra-obi/shared", "/static/shared/", /^(internal\/)?[^/]+\.ts$/),
    ...modules,
  ]);

  const preloads = apps
    .map((app) => clientUrl(app, app.appJs))
    .map((url) => `\n  <link rel="modulepreload" href="${attr(v(url))}">`)
    .join("");
  const styles = apps
    .flatMap((app) => app.appCss.map((file) => clientUrl(app, file)))
    .map((url) => `\n  <link rel="stylesheet" href="${attr(v(url))}">`)
    .join("");
  return page(astrad.brand, astrad.brand.name, coreCss, `
  <!-- boot: the import map, the client context, then the client: imported, so the import map versions it too -->
  <script type="importmap">${scriptJson({ imports })}</script>
  <script type="application/json" id="astra-client-context">${scriptJson(clientContext(astrad, user))}</script>
  <script type="module">import "/static/js/astra-ui.ts";</script>${preloads}${styles}`, "", v);
}

/** Return `url` with its file's version, if it has one: "/static/js/dom.ts?v=...". */
type Versioned = (url: string) => string;

/** Astra's own stylesheets, by canonical URL, in order. */
const coreCss = ["/static/css/tokens.css", "/static/css/icon.css", "/static/css/chart.css", "/static/css/schematic.css", "/static/css/tree.css", "/static/css/shell.css"];

/**
 * Return an HTML page titled `title`, with `brand`'s favicon,
 * the stylesheets at the URLs `css`, and `head`, in its head;
 * `v` versions the stylesheet URLs.
 */
function page(brand: Brand, title: string, css: string[], head: string, body = "", v: Versioned = (url) => url): string {
  const links = css.map((url) => `\n  <link rel="stylesheet" href="${attr(v(url))}">`).join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${attr(title)}</title>
  ${brand.faviconLink()}
  <link rel="preload" href="/static/fonts/inter-4-1.woff2" as="font" type="font/woff2" crossorigin>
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
function noAccessHtml(brand: Brand): string {
  return messageHtml(brand, "403", "No access", "You do not have access to this page. Ask your admin if you need it.");
}

/** Return the Not found page: the same as the client's (error-page.ts). */
function notFoundHtml(brand: Brand): string {
  return messageHtml(brand, "404", "Page not found",
    "There is no page at this address. The link may be wrong, or the page may have moved.");
}

/**
 * Return the Unavailable page, for a page of a project that
 * cannot be read now: the same as the client's (error-page.ts),
 * offering to try `path` again.
 */
function unavailableHtml(brand: Brand, path: string): string {
  return messageHtml(brand, "503", "Project data unavailable",
    "The project's data cannot be read right now. Try again in a minute, and if it keeps happening, tell your admin.",
    { href: path, label: "Try again" });
}

/**
 * Return the Error page for a page the server failed: the same as the
 * client's (error-page.ts), but with no details, which stay in the log.
 */
function errorHtml(brand: Brand): string {
  return messageHtml(brand, "500", "Something went wrong",
    "The server could not finish this request. Try again, and if it keeps happening, tell your admin.");
}

/**
 * Return a message page, marked with `brand`: a big `code`, a
 * heading, a line of text, and a link: home, unless `action`
 * says.
 */
function messageHtml(brand: Brand, code: string, title: string, text: string, action = { href: "/", label: "Go home" }): string {
  return page(brand, `${title} - ${brand.name}`, coreCss, "", `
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
