# ATACCothèque – Client

The web interface of ATACCothèque, where students browse and submit past exams
and the association manages them.

It is a single-page application built with React, TypeScript, Vite, Tailwind
CSS and [shadcn/ui](https://ui.shadcn.com). It compiles to static files, which
the [server](../server/README.md) serves in production.

## Pages

| Path                   | Purpose                                     | Access                 |
| ---------------------- | ------------------------------------------- | ---------------------- |
| `/`                    | Landing page                                | Everyone               |
| `/search`              | Search and filter the exams                 | Everyone               |
| `/exam/:examId`        | Read an exam and its annexes                | Everyone               |
| `/upload`              | Submit an exam, published after validation  | Everyone               |
| `/contact`             | Contact the association                     | Everyone               |
| `/login`               | Log in with a passkey or a password         | Logged-out users       |
| `/2fa-challenge`       | 2FA code, after the password                | During login           |
| `/onboarding`          | First login: new password, passkey or 2FA   | New accounts           |
| `/admin/dashboard`     | Overview                                    | Logged-in users        |
| `/admin/security`      | Manage one's own password, passkeys and 2FA | Logged-in users        |
| `/admin/sessions`      | See and close one's own sessions            | Logged-in users        |
| `/admin/exams`         | List of all the exams                       | `MANAGE_EXAMS`         |
| `/admin/validExam`     | Validate the submitted exams                | `MANAGE_EXAMS`         |
| `/admin/manageExam`    | Edit an exam                                | `MANAGE_EXAMS`         |
| `/admin/pedago`        | Majors, levels, tracks, courses, exam types | `MANAGE_PEDAGO`        |
| `/admin/users`         | Accounts and roles                          | `MANAGE_USERS`         |
| `/admin/import-export` | Backups                                     | `MANAGE_IMPORT_EXPORT` |

Hiding a page is only a convenience: the server checks the permissions on
every request.

## Communication with the server

The client only talks to the server, through two paths:

- `/api` for all the data, with the session kept in an `HttpOnly` cookie
- `/meili` for the search, which the server forwards to Meilisearch

It holds no secret, and in particular no Meilisearch key.

## Structure

```
src/
├── App.tsx        # Routes
├── routes/        # Pages, with the administration in routes/admin
├── components/    # Shared components, with the shadcn/ui ones in components/ui
├── contexts/      # Authentication state
├── services/      # HTTP client for the API
├── hooks/         # Shared hooks
├── config/        # Endpoints, permissions, navigation and icons
└── lib/           # Helpers
```

To work on it, see the [development guide](../../docs/DEVELOPMENT.md).
