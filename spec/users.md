# Users

Who can sign in to Astra, how they sign in, and how they are managed. What
each user may then do is in [access.md](access.md).

Astra's users are Astra's own, kept in Astra's database. They are separate
from Novant's users: a Novant account does not sign in to Astra.

## A user

| Field      | What                                                        |
|------------|-------------------------------------------------------------|
| `username` | what they sign in with: unique, and not case-sensitive      |
| `name`     | the name Astra shows, such as in the account menu: required |
| `email`    | their email address: optional, and unique when set          |
| `password` | a hash of their password, never the password                |
| `admin`    | whether they are an admin                                   |
| `grants`   | their default level, and grants on apps (see access.md)     |

A user's name is one field, not a first and a last name: many names do not
split that way, and shared accounts have neither. It is required, at most 100
characters, and need not be unique: two people can share a name, and their
usernames tell them apart.

There is always at least one admin: Astra refuses to delete the last admin,
or to take away their admin.

## Usernames

A username is 1 to 64 characters of ASCII letters, digits, and `.` `_` `-`
`+`, with at most one `@`, not first or last. Astra stores it as entered, and
compares it without regard to case: `Alice` and `alice` are the same user, and
Astra shows `Alice` if that is how it was entered.

```
alice
front-desk
alice@acme.com
```

Every character a username may have is one an email address may have: a
username is either an email address, or a valid start of one. So a site can
use email addresses as usernames now, and Astra can ask for emails later
without making any existing username invalid.

A username is not checked as an address, even when it looks like one: a
user's address is their `email`, separate from the username.

## Email

A user's email is optional: shared accounts, such as `front-desk`, have no
inbox. When set, it is unique, compared without regard to case, and must look
like an address: one `@`, with something on each side, no spaces, at most 254
characters. Astra checks only its form, never sends to it to prove it.

Astra does not send email yet. When it does, such as for password resets, a
feature that needs an email works only for users who have one.

## Passwords

A password is at least 15 characters, or at least 8 characters including a
number and a lowercase letter. A password that does not meet it is refused
with:

```
Make sure it's at least 15 characters OR at least 8 characters including a
number and a lowercase letter.
```

Astra stores a hash of each password, made with scrypt (from `node:crypto`)
and a random salt per user, along with the scrypt settings used, so the
settings can be raised later without breaking existing passwords. Astra
compares hashes in constant time.

There is no reset by email. A user changes their own password; an admin can
set a new one for any user.

## Signing in

A user signs in with their username and password:

| Route                | Access   | Does                                           |
|----------------------|----------|------------------------------------------------|
| `GET /auth/signin`   | `public` | the sign-in page; signed in, goes on to `next` |
| `POST /auth/signin`  | `public` | the page's form: checks it, starts a session   |
| `POST /auth/signout` | `public` | ends the session, if there is one              |

Signing in and out live under `/auth/`, apart from `/data/` and `/action/`:
they are Astra's own, never an ext's.

A failed sign-in says only that the username or password is wrong, never
which, and answers after a fixed delay, to slow guessing.

`next` is where to go once signed in: the page someone asked for before being
sent to sign in. Astra keeps it only if it is a path on this site, starting
with a single `/`; anything else (`//evil.test`, `https://evil.test`) goes to
`/`, so the sign-in page can never send anyone to another site.

## Sessions

Signing in starts a session: a random 32-byte token, sent to the browser in a
cookie and sent back with every request.

| Cookie setting | Why                                               |
|----------------|---------------------------------------------------|
| `HttpOnly`     | page scripts cannot read the token                |
| `SameSite=Lax` | other sites cannot send it with their requests    |
| `Secure`       | sent only over HTTPS, if Astra is served by HTTPS |
| `Path=/`       | sent to every route                               |

Astra stores a hash of the token, never the token, so a copy of the database
does not let anyone sign in.

A session ends when the user signs out, or after 14 days unused. Changing a
user's password, or deleting the user, ends all of their sessions.

As a second guard against other sites, Astra refuses a `POST` whose `Origin`
header is not Astra's own.

## The first admin

Astra never has a default user or password, and does not start until it has
an admin. With none, it stops and prints how to add the first admin:

```
astra: startup failed: no admin user; add the first admin with:
  astra user add            (installed)
  npm run astra user add    (from source)
```

Since the last admin cannot be deleted, a running Astra always has an admin.

## Managing users

Admins manage users in Astra's settings: add a user, set their grants and
admin, set a new password, and delete them.

Any user can change their own name and password, from the account menu.

## Kiosks

Astra always requires signing in: nothing but the sign-in page is shown to
someone who is not signed in. A kiosk, such as a lobby or control room
display, is an ordinary user with `read` on the apps it shows: an admin adds
it (`lobby`), and someone signs in on the display once. A display that stays on
keeps using its session, so it stays signed in. Deleting the user, or setting
its password, signs the display out.

## The command line

`astra user` manages users from the machine Astra runs on: for the first
admin, and for when no admin can sign in.

```
astra user add                   asks for each detail, then confirms
astra user delete {username}     refuses the last admin
astra user password {username}   sets a new password, ends their sessions
astra user list                  username, name, email, admin
```

`add` asks for the username, name, email, whether they are an admin, and the
password twice, checking each answer as it is given and asking again if it
breaks a rule. It then shows the new user and asks to confirm. The first user
is always an admin, so for them it does not ask.

- It keeps the same rules as settings, through the same `UserStore`: the
  username, email, and password rules, and never deleting the last admin.
- A user who is not an admin has no grants until an admin sets them.
- It takes no options, only words, so it runs the same through npm from
  source (`npm run astra user add`), where npm would keep any `--option` for
  itself.
- It asks for passwords, never taking them as arguments, so they are not left
  in the shell's history or the process list. It needs a terminal to ask.
- It works whether Astra is running or not. Astra reads sessions from the
  database on every request, so `password` and `delete` end the user's
  sessions at once.

The command line adds no power: whoever can run it can already read and write
`var/` and `.env`. So those files are the boundary, and only the account Astra
runs as may read them: Astra creates `var/` readable by that account alone.

## In the browser

The server decides who sees what. A page (`/`, `/proj/...`) asked for by
someone not signed in redirects to `/auth/signin?next={page}`: the sign-in
page. Once signed in, they go on to `next`.

The sign-in page is the one page someone not signed in can see, and it shows
them none of Astra's code. It is self-contained: one HTML page, with its own
styles and a few lines of script written into it, sharing nothing with the
app. It posts a plain form, so it works even without its script, and its
colors follow the system's light or dark setting. Besides the page, someone
not signed in can fetch only the brand images (`/static/brand/`): the app's
code and styles (`/static/js/`, `/static/css/`) need `user` access.

For someone signed in, the index page is built for each request. Its
`ClientContext` carries the user (username, name, admin), and only the exts
that user can read. So the client loads no code for apps the user cannot use,
and has no access rules of its own: it shows a tab for each app it was given.
Pages are never cached, since they differ by user.

The server checks every route itself, whatever the client shows. When a
request answers 401, the session has ended: the client goes to sign in, and
comes back to the page it was on.
