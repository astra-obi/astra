// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Auth, client side: going to sign in, and signing out. Who is signed in is
// the server's to decide: these only move between its pages.
//

/** Go to the sign-in page, coming back to this page once signed in. */
export function gotoSignin(): void {
  location.assign(`/auth/signin?next=${encodeURIComponent(location.pathname + location.search)}`);
}

/** Sign out, then go to the sign-in page. */
export async function signout(): Promise<void> {
  try {
    await fetch("/auth/signout", { method: "POST" });
  } finally {
    location.assign("/auth/signin");
  }
}
