// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppRoute } from "@astra-obi/client/app-route";
import EquipPage from "./pages/equip-page.ts";

//////////////////////////////////////////////////////////////////////////
// EquipApp
//////////////////////////////////////////////////////////////////////////

export default class EquipApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/", page: EquipPage },
    ];
  }
}
