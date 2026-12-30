---
title: Users and access
description: Add the people who sign in to Astra, and what each can do.
---

Everyone signs in to Astra with a user of their own. Astra keeps its own
users, apart from Novant's: a Novant account does not sign in to Astra.

You manage users from the command line, in your copy of Astra, on the
machine it runs on. A change takes effect at once, with no restart.

## Add a user

```sh
npm run astra user add
```

It asks for each detail, then confirms before it adds the user:

| Detail   | What                                                       |
| -------- | ---------------------------------------------------------- |
| Username | What they sign in with, in upper or lower case             |
| Name     | The name Astra shows; the username, if you leave it empty  |
| Email    | Optional                                                   |
| Admin    | Whether they are an admin; the first user always is        |
| Password | Asked for twice, and not shown as you type                 |

A password needs at least 15 characters, or at least 8 with a number and a
lowercase letter.

A username can have letters, digits, and `.`, `_`, `-`, or `+`, and one `@`,
so an email address works as one.

Astra doesn't start until it has an admin.

## List and delete users

```sh
npm run astra user list
npm run astra user delete {username}
```

Deleting a user signs them out everywhere. Astra always keeps one admin, so
it refuses to delete the last.

## Set a password

```sh
npm run astra user password {username}
```

This also signs the user out everywhere. Astra sends no email, and has no
page to change a password, so someone who forgets theirs has to ask you to
set a new one.

## What each user can do

Every user can see every project and every app. An admin can also use
anything an app keeps for admins, or for people who can change things.

Astra's own apps only show data, so in them, everyone can do the same. The
difference matters once you add an app that changes something: for now, only
admins can use those parts of it. {@link guides/apps/server#access} shows how
an app says who can use what.

There is no way yet to hide an app from a user, or to let someone who isn't
an admin make changes.

## Signing out

A user stays signed in until they sign out, from the menu at the top right,
or until they haven't used Astra for 14 days.
