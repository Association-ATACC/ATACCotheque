# <img src="app/client/public/atacc_logo.png" width="70" alt=""> ATACCothèque

ATACCothèque is a platform to store and browse past university exams. Our association collects, organises and shares them to help students prepare for their own.

- [Tech stack](#tech-stack)
- [Production with Docker](#production-with-docker)
- [Production with NixOS](#production-with-nixos)
- [Configuration](#configuration)
- [Development](#development)
- [Tests](#tests)
- [Contributing](#contributing)

## Tech stack

| Part     | Technologies                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------ |
| Frontend | React, Vite, TypeScript, Tailwind CSS, [shadcn/ui](https://ui.shadcn.com), axios, lucide-react     |
| Backend  | Express, TypeScript, [Prisma](https://www.prisma.io), jsonwebtoken, running on [Bun](https://bun.sh) |
| Database | PostgreSQL                                                                                       |
| Search   | [Meilisearch](https://www.meilisearch.com), fast and tolerant to typos                             |

In production, the backend is the only entry point:

| Route     | Content                                                                                     |
| --------- | ------------------------------------------------------------------------------------------- |
| `/`       | Frontend                                                                                    |
| `/api/`   | API                                                                                         |
| `/meili/` | Exam search. Nothing else from Meilisearch is exposed, and its key never leaves the server. |

```
.
├── app/
│   ├── Dockerfile            # Production image (frontend + backend)
│   ├── client/               # Frontend, with its Dockerfile.dev
│   └── server/               # Backend, with its Dockerfile.dev
├── docker-compose.yml        # Production
├── docker-compose.dev.yml    # Development
├── .env.example              # Settings for docker-compose.yml
├── flake.nix
└── nix/                      # Packages, NixOS module and tests
```

## Production with Docker

You need Docker and Docker Compose.

```bash
cp .env.example .env    # then change every value
docker compose up -d --build
```

The application listens on http://localhost:8099. Exams are stored in `../files` and backups in `../export`, next to the repository.

**First login:** the first start creates the account `admin` with the password `admin`. Log in right away to change the password and set up MFA, before exposing the service.

**HTTPS:** browsers only send the session cookie over HTTPS, except on `localhost`. Put an HTTPS reverse proxy in front of port 8099, and let it accept request bodies of 250 MB (25 GB on `/api/export/upload`).

### Useful commands

```bash
docker compose ps                       # Status
docker compose logs -f backend          # Logs of a service
docker compose restart backend          # Restart a service
docker compose exec backend sh          # Shell in a container
docker compose exec postgresql sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
docker compose down                     # Stop everything
docker compose down -v                  # Stop and DELETE the database and search index
```

## Production with NixOS

The flake provides a NixOS module, `services.ataccotheque`, that does not use containers. See [nix/README.md](nix/README.md).

## Configuration

Environment variables of the backend, already set by Docker Compose and by the NixOS module. None has a default value, and all of them except `CLIENT_DIR` are required: the server refuses to start and lists the ones that are missing or invalid. `API_PREFIX` can be empty, but must be defined.

| Variable                            | Purpose                                                    | Docker                 | NixOS                           |
| ----------------------------------- | ---------------------------------------------------------- | ---------------------- | ------------------------------- |
| `NODE_ENV`                          | `production` or `development`                              | `production`           | `production`                    |
| `DATABASE_URL`                      | PostgreSQL connection URL                                  | from `.env`            | `database.*` options            |
| `MEILI_HOST`, `MEILI_MASTER_KEY`    | Meilisearch URL and key                                    | from `.env`            | `meilisearch.*` options         |
| `JWT_SECRET`                        | Signs the sessions                                         | from `.env`            | `jwtSecretFile` option          |
| `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGIN` | Domain and public URL, used by passkeys                    | from `.env`            | `domain` option                 |
| `FILES_DIR`                         | Exams and annexes                                          | `/app/files`           | `/var/lib/ataccotheque/files`   |
| `EXPORT_DIR`                        | Backup archives                                            | `/app/export`          | `/var/lib/ataccotheque/export`  |
| `CLIENT_DIR`                        | Built frontend to serve (unset or empty: API only)         | `/app/client`          | `frontend` package              |
| `API_PREFIX`                        | Path of the API (empty: the root)                          | `/api`                 | `/api`                          |
| `HOST`, `PORT`                      | Listening address and port                                 | `0.0.0.0`, `3000`      | `127.0.0.1`, `3000`             |
| `CORS_ORIGIN`                       | Origin allowed to call the API                             | `WEBAUTHN_ORIGIN`      | `WEBAUTHN_ORIGIN`               |
| `TRUST_PROXY`                       | Reverse proxies whose `X-Forwarded-For` header is trusted  | `loopback,uniquelocal` | `loopback`                      |

### Backups

Administrators can create, download, upload and restore backups from the Import/Export page. Paths in the database are relative to `FILES_DIR`, so a backup can move between Docker and NixOS.

Restoring replaces the exams and the course structure. It does **not** restore accounts, roles or passkeys. Archives do contain password hashes and MFA secrets: keep them private and never commit them.

## Development

### Starting

```bash
docker compose -f docker-compose.dev.yml up --build --force-recreate --renew-anon-volumes
```

On the first start, create the tables and the default account, then restart the backend:

```bash
docker compose -f docker-compose.dev.yml exec backend bunx prisma migrate dev
docker compose -f docker-compose.dev.yml exec backend bunx prisma db seed
docker compose -f docker-compose.dev.yml restart backend
```

| Service     | URL                   |
| ----------- | --------------------- |
| Frontend    | http://localhost:5173 |
| Backend     | http://localhost:3000 |
| Meilisearch | http://localhost:7700 |
| Adminer     | http://localhost:8080 |

To browse the database with Adminer, choose the system `PostgreSQL`, the server `postgresql`, the user `dev_user`, the password `devpassword` and the database `ataccotheque_dev`.

### Editor support

Your editor needs the dependencies on your machine, outside of Docker. Run in both `app/client` and `app/server`:

```bash
bun install
```

The Prisma client is generated from the schema. In `app/server`, run this again after each schema change:

```bash
DATABASE_URL=postgresql://localhost/unused bunx prisma generate
```

With Nix, `nix develop` provides Bun, Node.js, Prisma, PostgreSQL and Meilisearch.

### Adding a dependency

Run `bun add <package>` in `app/client` or `app/server`, then rebuild the containers with the start command above. Also [update the hash used by Nix](nix/README.md#updating-dependencies), otherwise CI fails.

### Changing the database schema

Edit `app/server/prisma/schema.prisma`, then create a migration with a short description of the change:

```bash
docker compose -f docker-compose.dev.yml exec backend bunx prisma migrate dev --name user_add_email
docker compose -f docker-compose.dev.yml exec backend bunx prisma generate
```

`app/server/prisma/seed.ts` fills the database with its default content. It runs at **every** start in production, so it must check what already exists.

## Tests

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on every push and pull request. The same end-to-end scenario, [`nix/tests/e2e.sh`](nix/tests/e2e.sh), covers login with MFA, upload, validation, search, backup and restore on Docker and on NixOS.

To run it against Docker, on an **empty** installation, since it changes the admin password and creates data (requires `curl`, `jq` and `oathtool`):

```bash
bash -euo pipefail nix/tests/e2e.sh http://localhost:8099
```

For Nix, see [nix/README.md](nix/README.md#tests).
