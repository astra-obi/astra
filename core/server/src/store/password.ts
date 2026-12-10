// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Password hashing, with scrypt from node:crypto (see spec/users.md). A hash
// carries the settings it was made with, so they can be raised later and old
// hashes still verify:
//
//   scrypt${log2 N}${r}${p}${salt base64}${hash base64}
//

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/** The scrypt settings for new hashes (OWASP: N = 2^17, r = 8, p = 1). */
const LOG_N = 17;
const R = 8;
const P = 1;

/** Bytes of salt, and of hash. */
const SALT_LEN = 16;
const HASH_LEN = 32;

/** Hash `password`, with a new random salt. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const hash = await derive(password, salt, LOG_N, R, P, HASH_LEN);
  return ["scrypt", LOG_N, R, P, salt.toString("base64"), hash.toString("base64")].join("$");
}

/**
 * Return whether `password` matches `encoded`, a hash from hashPassword.
 * Compare in constant time. Throw if `encoded` is not a hash this code can
 * read.
 */
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split("$");
  const [kind, logN, r, p, salt, hash] = parts;
  if (parts.length !== 6 || kind !== "scrypt") {
    throw new Error("password: not a scrypt hash");
  }
  const want = Buffer.from(hash, "base64");
  const got = await derive(password, Buffer.from(salt, "base64"), Number(logN), Number(r), Number(p), want.length);
  return timingSafeEqual(got, want);
}

/** Run scrypt. */
function derive(password: string, salt: Buffer, logN: number, r: number, p: number, len: number): Promise<Buffer> {
  const N = 2 ** logN;
  // scrypt needs 128 * N * r bytes; Node's default limit (32 MB) is below that
  const maxmem = 2 * 128 * N * r;
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFC"), salt, len, { N, r, p, maxmem }, (err, key) => {
      if (err) {
        reject(err);
      } else {
        resolve(key);
      }
    });
  });
}
