// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// The Astra environment layout:
//
//   my-site/           homeDir
//     astra.json       public settings
//     .env             secrets
//     exts/            extDir: one ext-{id} folder per ext
//       ext-hello/
//         ext.json
//         ...
//     var/             var data
//       astra.db
//

export interface Env {
  /** Path to the root of current installation.  */
  homeDir: string;

  /** Path to extensions dir (`{homeDir}/exts`) */
  extDir: string;

  /** Path to the var data dir (`{homeDir}/var`) */
  varDir: string;
}
