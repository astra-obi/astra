// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppRoute } from "@astra-obi/client/app-route";
import EntityPage from "./pages/entity-page.ts";
import ListPage from "./pages/list-page.ts";
import ProjPage from "./pages/proj-page.ts";
import SamplePage from "./pages/sample-page.ts";
import SamplesPage from "./pages/samples-page.ts";

//////////////////////////////////////////////////////////////////////////
// HelloApp
//////////////////////////////////////////////////////////////////////////

export default class HelloApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/",               page: ProjPage    },
      { path: "/samples",        page: SamplesPage },
      { path: "/samples/{name}", page: SamplePage  },
      { path: "/{kind}",         page: ListPage    },
      { path: "/{kind}/{id}",    page: EntityPage  },
    ];
  }
}
