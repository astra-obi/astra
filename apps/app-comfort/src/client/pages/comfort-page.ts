// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { Page } from "@astra-obi/client/page";
import { roomsOf } from "../comfort.ts";
import { LiveReadings } from "../live-readings.ts";
import { RoomsView, typeIcon } from "../rooms-view.ts";
import { homeSpace } from "../space-tree.ts";

//////////////////////////////////////////////////////////////////////////
// ComfortPage
//////////////////////////////////////////////////////////////////////////

/**
 * The Comfort home page: how every room in the project is for
 * the people in it, now. It is the page of the home space, the
 * one at the top of the sidebar's tree, if there is just one:
 * its name heads it, as on its own page. With more, it shows
 * every room, its summary boxes leading. Then the rooms that
 * need attention, worst first, with what is wrong; then a tile
 * for each room, by floor.
 */
export default class ComfortPage extends Page {

  /** Start reading every room, and wait for the first read. */
  override async load(): Promise<void> {
    this.setTitle("Comfort");
    const proj = this.cx.proj();
    const rooms = roomsOf(proj);
    const live = new LiveReadings(this.cx, rooms);
    const home = homeSpace(proj, rooms);
    this.#view = home === undefined
      ? new RoomsView(this.cx, rooms, live, {})
      : new RoomsView(this.cx, rooms, live, { title: home.name, icon: typeIcon(this.cx, home) }, home.id);
    await live.firstRead();
  }

  render(): HTMLElement {
    return this.#view!.render();
  }

  /** The view of the rooms, once loaded. */
  #view: RoomsView | undefined;
}
