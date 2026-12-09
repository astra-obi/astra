// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// The Astra enviornment layout.
//
// Running from source (git repo):
//
//   astra-obi/         homeDir: the git repo
//     astra.json
//     .env
//     core/            core packages: astra, server, client, shared
//     dx/              dx-novant
//     exts/            extDir
//       ext-hello/
//         ext.json
//         src/
//
// For production systems that are installed:
//
//   my-site/           homeDir
//     astra.json
//     .env
//     exts/            extDir: exts always installed into ext/ dir
//       ext-hello/
//         ext.json
//         ...
//       ext-acme/
//         ext.json
//         ...
//

export interface Env {
  /** Path to the root of current installation.  */
  homeDir: string;

  /** Path to extensions dir (must exist under `homeDir`) */
  extDir: string;
}
