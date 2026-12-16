// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Hello ext, server side: a data route, and one that fails
//

import { ExtServer } from "@astra-obi/server/ext-server";
import type { HttpRoute } from "@astra-obi/server/http-route";

export default class HelloServer extends ExtServer {
  override routes(): HttpRoute[] {
    return [
      // GET /data/proj/{proj}/ext/hello/status
      {
        method: "GET",
        path: "/status",
        access: "read",
        handler: async () => {
          const proj = await this.cx.proj();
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
