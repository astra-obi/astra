// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// The Astra environment layout:
//
//   my-site/           homeDir
//     astra.json       public settings
//     .env             secrets
//     apps/            appDir: one app-{id} folder per app
//       app-hello/
//         app.json
//         ...
//     var/             var data
//       astra.db
//

export interface Env {
  /** Path to the root of current installation.  */
  homeDir: string;

  /** Path to apps dir (`{homeDir}/apps`) */
  appDir: string;

  /** Path to the var data dir (`{homeDir}/var`) */
  varDir: string;
}
