// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Hello ext, server side: a data route, and one that fails
//

import { ExtServer } from "@astra-obi/server/ext-server";
import type { ExtRoute } from "@astra-obi/server/ext-route";

export default class HelloServer extends ExtServer {
  override routes(): ExtRoute[] {
    return [
      // GET /data/proj/{proj}/ext/hello/status
      {
        method: "GET",
        path: "/status",
        access: "read",
        handler: async (req, args, cx) => {
          const proj = await cx.proj();
          return Response.json({ ext: this.ext.name, proj: proj.meta.name });
        },
      },

      // GET /data/proj/{proj}/ext/hello/fail: fails, for the client's
      // samples/server-error page, to show how Astra shows a server error
      {
        method: "GET",
        path: "/fail",
        access: "read",
        handler: () => {
          throw new Error("hello: a sample server error");
        },
      },
    ];
  }
}
