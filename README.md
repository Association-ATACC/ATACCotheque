# <img src="app/client/public/atacc_logo.png" width="70" alt=""> ATACCothèque

ATACCothèque is a platform to store and browse past university exams. Our association collects, organises and shares them to help students prepare for their own.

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
├── docs/                     # Development and contribution guides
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

## Documentation

| Document                                     | Content                                                           |
| -------------------------------------------- | ----------------------------------------------------------------- |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)   | Run the project locally, make common changes, test, troubleshoot  |
| [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) | Report a problem, conventions, pull requests                      |
| [app/client/README.md](app/client/README.md) | Client: pages, structure                                          |
| [app/server/README.md](app/server/README.md) | Server: routes, security, backups, structure                      |
| [nix/README.md](nix/README.md)               | Nix packages, NixOS module and its options                        |

Contributions are welcome: start with [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).
