// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { AppServer } from "@astra-obi/server/app-server";
import type { AppServerRoute } from "@astra-obi/server/app-server-route";

//////////////////////////////////////////////////////////////////////////
// HelloServer
//////////////////////////////////////////////////////////////////////////

export default class HelloServer extends AppServer {
  override routes(): AppServerRoute[] {
    return [
      // GET /app/hello/proj/{proj}/status
      {
        method: "GET",
        path: "/status",
        access: "read",
        handler: async (req, args, cx) => {
          const proj = await cx.proj();
          return Response.json({ app: this.app.name, proj: proj.meta.name });
        },
      },

      // GET /app/hello/proj/{proj}/fail: fails, for the client's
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
