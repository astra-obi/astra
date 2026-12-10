// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// UserInfo: the client's view of the server's User (see spec/overview.md)
//

/** Client side info on the signed-in user. */
export interface UserInfo {

  /** Current user username. */
  readonly username: string;

  /** Current user display name. */
  readonly name: string;

  /** Is current user an admin. */
  readonly admin: boolean;
}
