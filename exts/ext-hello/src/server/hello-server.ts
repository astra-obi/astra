// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Hello ext, server side: one data route
//

import { ExtServer } from "@astra-obi/server/ext-server";
import type { HttpRoute } from "@astra-obi/server/http-route";

export default class HelloServer extends ExtServer {
  routes(): HttpRoute[] {
    return [
      // GET /data/proj/{proj}/ext/hello/status
      {
        method: "GET",
        path: "/status",
        access: "read",
        handler: async () => {
          const proj = await this.cx.dx.proj();
          return Response.json({ ext: this.ext.name, proj: proj.name });
        },
      },
    ];
  }
}
