// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { Page } from "@astra-obi/client/page";
import { roomsOf } from "../comfort.ts";
import { LiveReadings } from "../live-readings.ts";
import { RoomsView } from "../rooms-view.ts";

//////////////////////////////////////////////////////////////////////////
// ComfortPage
//////////////////////////////////////////////////////////////////////////

/**
 * The Comfort home page: how every room in the project is for
 * the people in it, now. Its title sums up how many need
 * attention; then those rooms, worst first, with what is
 * wrong; then a tile for each room, by floor.
 */
export default class ComfortPage extends Page {

  /** Start reading every room, and wait for the first read. */
  override async load(): Promise<void> {
    this.setTitle("Comfort");
    const rooms = roomsOf(this.cx.proj());
    const live = new LiveReadings(this.cx, rooms);
    this.#view = new RoomsView(this.cx, rooms, live, { overline: "Comfort" });
    await live.firstRead();
  }

  render(): HTMLElement {
    return this.#view!.render();
  }

  /** The view of the rooms, once loaded. */
  #view: RoomsView | undefined;
}
