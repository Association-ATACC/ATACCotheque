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
| `/api/user/mfa`                                             | Second step of the login                        |
| `/api/auth/passkey`                                         | Login with a passkey                            |
| `/api/onboarding`                                           | First login: new password and MFA setup         |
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

## Security

- **Sessions** are signed tokens in `HttpOnly`, `SameSite=Strict` cookies,
  sent only over HTTPS in production.
- **MFA** uses an authenticator app (TOTP) or a passkey (WebAuthn).
- **Permissions** come from the roles of the user: `MANAGE_USERS`,
  `MANAGE_PEDAGO`, `MANAGE_EXAMS` and `MANAGE_IMPORT_EXPORT`.
- **Rate limits** protect the login, the MFA verification and the public
  upload.
- **The Meilisearch key** never leaves the server.

## Backups

A backup is an archive containing the files and the content of the database.
Restoring one replaces the exams and the course structure, then rebuilds the
search index. Accounts, roles and passkeys are not restored.

Archives contain password hashes and MFA secrets, so they must stay private.

## Structure

```
├── app.ts         # Entry point
├── config/        # Environment variables
├── routes/        # Paths and their access rules
├── controllers/   # Request handling
├── middlewares/   # Authentication, permissions, uploads
├── lib/           # Database, search index, backups, MFA, rate limits
├── utils/         # Helpers
└── prisma/        # Database schema, migrations and default content
```

The environment variables are described in the
[main README](../../README.md#configuration).

To work on it, see the [development guide](../../docs/DEVELOPMENT.md).
