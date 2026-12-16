// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// Props
//////////////////////////////////////////////////////////////////////////

/**
 * List of properties where both key and value are strings.
 *
 *     // "2024-03-09"
 *     const date = asset.props["install_date"];
 */
export type Props = Record<string, string>;
