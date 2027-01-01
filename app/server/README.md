# ATACCothèque – Server

The backend of ATACCothèque. It exposes the API, stores the exams, and is the
single entry point of the application: it also serves the
[client](../client/README.md) and forwards the search to Meilisearch.

It is written in TypeScript with Express and runs on Bun. Data lives in
PostgreSQL, accessed through Prisma, and files are stored on disk.

## Routes

The API is mounted under `API_PREFIX`, which is `/api` in production.

| Path                                                        | Purpose                                         |
| ----------------------------------------------------------- | ----------------------------------------------- |
| `/api/health`                                               | Health check                                    |
| `/api/user`                                                 | Login, logout and accounts                      |
| `/api/user/2fa`                                             | 2FA code, after the password                    |
| `/api/auth/passkey`                                         | Login with a passkey                            |
| `/api/auth-methods`                                         | Password, passkeys and 2FA of the current user  |
| `/api/sessions`                                             | Open sessions of the current user               |
| `/api/onboarding`                                           | Progress of the first login                     |
| `/api/role`                                                 | Roles and their permissions                     |
| `/api/major`, `/level`, `/parcours`, `/course`, `/examType` | Course structure                                |
| `/api/pastExam`                                             | Submission, validation and reading of the exams |
| `/api/export`                                               | Backup and restore                              |
| `/meili/indexes/exams/search`                               | Exam search, the only Meilisearch route exposed |
| Anything else                                               | The client, when `CLIENT_DIR` is set            |

## Exams

Anyone can submit an exam, as a PDF with optional annexes. It stays private
until a user with `MANAGE_EXAMS` validates it. It then becomes public and is
added to the search index.

Files are stored in `FILES_DIR`, in one folder per course. The database keeps
their path relative to that directory, so the data can move to another
installation.

PDFs are compressed when they are submitted:
[qpdf](https://qpdf.readthedocs.io) converts the images stored without loss to
JPEG, as some scanners produce pages of 15 MB. Text, drawings and images
already in JPEG are left untouched.

Before that, they are rebuilt with only the visible content of their pages
(`lib/pdfSanitizer.ts`): JavaScript, actions, forms and attached files are
removed. Drawings, highlights, notes, links to websites and links between
pages are kept.

## Authentication

An account can have both ways to log in, and any number of passkeys:

- **Passkey** (WebAuthn): enough on its own. The device or the FIDO key must
  check a PIN or a fingerprint, so no password is asked.
- **Password and 2FA**: the password, then a code from an authenticator app
  (TOTP) or a backup code.

A password alone never opens an account that has a passkey: without 2FA, the
login by password is refused. It is only accepted on a new account, to set up
a first method.

Users change their password, which requires the current one, and manage their
own methods on `/admin/security`. Adding or removing a method requires a login
in the last 15 minutes, and the last one cannot be removed. A user who has
lost access asks someone with `MANAGE_USERS` to reset the account: this
removes all its passkeys and its 2FA, and keeps the password. Changing the
username does the same.

## Security

- **Sessions** are stored in the database, and identified by a signed token in
  an `HttpOnly`, `SameSite=Strict` cookie, sent only over HTTPS in production.
  They end after 2 hours without activity, and after 7 days in any case. Users
  can close them on `/admin/sessions`. A new password or a reset by an
  administrator closes them too, except the one making the change.
- **Permissions** come from the roles of the user: `MANAGE_USERS`,
  `MANAGE_PEDAGO`, `MANAGE_EXAMS` and `MANAGE_IMPORT_EXPORT`.
- **Rate limits** protect the login, the 2FA code and the public upload.
- **The Meilisearch key** never leaves the server.

## Backups

A backup is an archive containing the files and the content of the database.
Restoring one replaces the exams and the course structure, then rebuilds the
search index. Accounts, roles and passkeys are not restored.

Archives contain password hashes and 2FA secrets, so they must stay private.

## Structure

```
├── app.ts         # Entry point
├── config/        # Environment variables
├── routes/        # Paths and their access rules
├── controllers/   # Request handling
├── middlewares/   # Authentication, permissions, uploads
├── lib/           # Database, search index, backups, authentication, rate limits
├── utils/         # Helpers
└── prisma/        # Database schema, migrations and default content
```

The environment variables are described in the
[main README](../../README.md#configuration).

To work on it, see the [development guide](../../docs/DEVELOPMENT.md).
