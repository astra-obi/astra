// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// URLs for the current project: the one in the page's URL
//
//   /proj/{id}/app/{app}/{path}       an app's page
//   /data/proj/{id}                   the project, as JSON
//   /app/{app}/proj/{id}/...          an app's server routes
//
// Apps never handle a project id: App builds their URLs from these.
//

/** @nodoc Return the project id in `path` ("/proj/{id}/..."), or undefined if it has none. */
export function projIdOf(path: string): string | undefined {
  const [first, id] = path.split("/").filter((s) => s !== "");
  if (first !== "proj" || id === undefined) {
    return undefined;
  }
  try {
    return decodeURIComponent(id);
  } catch {
    return undefined;
  }
}

/** @nodoc Return the id of the current project: the one in the page's URL. Throw if it has none. */
export function currentProjId(): string {
  const id = projIdOf(location.pathname);
  if (id === undefined) {
    throw new Error(`astra: no project in the URL: ${location.pathname}`);
  }
  return id;
}

/** @nodoc Return the URL of app `app`'s page at `path`, in the current project. */
export function pageUrl(app: string, ...path: string[]): string {
  return join(["proj", currentProjId(), "app", app, ...path]);
}

/**
 * @nodoc Return the URL of project `projId`'s home, or of app
 * `app`'s home in it: for moving to another project.
 */
export function projHomeUrl(projId: string, app?: string): string {
  return join(app === undefined ? ["proj", projId] : ["proj", projId, "app", app]);
}

/** @nodoc Return the URL of the current project's JSON data, or of what is at `path` under it. */
export function projDataUrl(...path: string[]): string {
  return join(["data", "proj", currentProjId(), ...path]);
}

/**
 * @nodoc Return the URL of app `app`'s server routes, in the
 * current project; a route's path goes after it.
 */
export function serverUrl(app: string): string {
  return join(["app", app, "proj", currentProjId()]);
}

/** @nodoc Return the URL of the current project's action at `path`. */
export function projActionUrl(...path: string[]): string {
  return join(["action", "proj", currentProjId(), ...path]);
}

/** Return `segs` as a path, each segment encoded. */
function join(segs: string[]): string {
  return "/" + segs.map(encodeURIComponent).join("/");
}
