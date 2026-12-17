// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Hello ext, server side: a data route, and one that fails
//

import { ExtServer } from "@astra-obi/server/ext-server";
import type { ExtServerRoute } from "@astra-obi/server/ext-server-route";

export default class HelloServer extends ExtServer {
  override routes(): ExtServerRoute[] {
    return [
      // GET /ext/hello/proj/{proj}/status
      {
        method: "GET",
        path: "/status",
        access: "read",
        handler: async (req, args, cx) => {
          const proj = await cx.proj();
          return Response.json({ ext: this.ext.name, proj: proj.meta.name });
        },
      },

      // GET /ext/hello/proj/{proj}/fail: fails, for the client's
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
