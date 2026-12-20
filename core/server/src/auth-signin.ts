// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// The sign-in page, GET /auth/signin: the one page someone not signed in can
// see. Self-contained on purpose: its styles and script are written here, in
// the page, and it loads nothing of the app's code; only the logo, icon and font.
// It posts a plain form, so it works without its script, which only keeps the
// button from being pressed twice. Its colors follow the system's light or
// dark setting.
//

import type { Brand } from "./brand.ts";

/**
 * Return the sign-in page, marked with `brand`; `username` and
 * `error` are shown again after a failure.
 */
export function signinPage(brand: Brand, opts: { next: string; username?: string; error?: string }): string {
  const { next, username = "", error = "" } = opts;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Sign in - ${escape(brand.name)}</title>
  ${brand.faviconLink()}
  <style>${css}</style>
</head>
<body>
  <main>
    <form method="post" action="/auth/signin">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="${brand.signin.dark}">
        <img src="${brand.signin.light}" alt="${escape(brand.name)}">
      </picture>
      <input type="hidden" name="next" value="${escape(next)}">
      <label for="username">Username</label>
      <input id="username" name="username" value="${escape(username)}" autocomplete="username"
        autocapitalize="none" spellcheck="false" required${username === "" ? " autofocus" : ""}>
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password"
        required${username === "" ? "" : " autofocus"}>
      <p class="error" role="alert">${escape(error)}</p>
      <button type="submit">Sign in</button>
    </form>
  </main>
  <script>
    // keep the button from being pressed twice while signing in
    document.querySelector("form").addEventListener("submit", (e) => {
      e.target.querySelector("button").disabled = true;
    });
  </script>
</body>
</html>
`;
}

/** The page's styles: its own, not the app's. */
const css = `
  @font-face {
    font-family: "Inter"; font-style: normal; font-weight: 100 900; font-display: swap;
    src: url("/static/fonts/inter-4-1.woff2") format("woff2");
  }
  :root {
    color-scheme: light dark;
    --bg: light-dark(#ffffff, #020617);
    --fg: light-dark(#111318, #e6e8eb);
    --muted: light-dark(#5b616b, #9aa1ab);
    --border: light-dark(#e2e8f0, #1e293b);
    --focus: light-dark(#5b4bd6, #a59cf7);
    --primary: #5b4bd6;
    --primary-fg: #ffffff;
    --error: light-dark(#b42318, #f97066);
  }
  body { margin: 0; background: var(--bg); color: var(--fg); font-family: "Inter", system-ui, sans-serif;
    font-feature-settings: "cv05" 1, "cv08" 1; }
  main { display: grid; place-items: center; min-height: 100vh; padding: 24px; box-sizing: border-box; }
  form {
    display: flex; flex-direction: column; width: 100%; max-width: 320px; padding: 32px;
    border: 1px solid var(--border); border-radius: 4px; background: var(--bg);
    box-shadow: 0 8px 24px light-dark(rgb(0 0 0 / 12%), rgb(0 0 0 / 50%));
  }
  picture { align-self: center; margin-bottom: 24px; }
  picture img { display: block; height: 32px; }
  label { margin: 0 0 4px; color: var(--muted); font-size: 13px; }
  input {
    margin-bottom: 16px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 4px;
    background: var(--bg); color: inherit; font: inherit;
  }
  input:focus { outline: 2px solid var(--focus); outline-offset: -1px; }
  .error { min-height: 1.4em; margin: 0 0 12px; color: var(--error); font-size: 13px; }
  button {
    padding: 9px; border: 0; border-radius: 4px; background: var(--primary); color: var(--primary-fg);
    font: inherit; font-weight: 600; cursor: pointer;
  }
  button:hover:not(:disabled) { background: color-mix(in srgb, var(--primary) 88%, black); }
  button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  button:disabled { opacity: 0.6; cursor: default; }
`;

/** Return `s` escaped for HTML text and double-quoted attribute values. */
function escape(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
