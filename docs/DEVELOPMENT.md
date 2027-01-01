# Development

How to run ATACCothèque on your machine, change it and test it.

To propose your changes, continue with [CONTRIBUTING.md](CONTRIBUTING.md). For what the code does and how it is organised, read the README of the [client](../app/client/README.md) and of the [server](../app/server/README.md).

- [Getting started](#getting-started)
- [Everyday commands](#everyday-commands)
- [Editor support](#editor-support)
- [Common changes](#common-changes)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)

## Getting started

You need Docker and Docker Compose. Everything runs in containers, and no `.env` file is needed.

Exams are stored in `../files-dev` and backups in `../export-dev`, next to the repository. Production uses other folders, containers and volumes, so nothing you do in development affects it.

**1. Start the containers:**

```bash
docker compose -f docker-compose.dev.yml up -d --build
```

**2. On the first start, create the tables and the default account:**

```bash
docker compose -f docker-compose.dev.yml exec backend bunx prisma migrate dev
docker compose -f docker-compose.dev.yml exec backend bunx prisma db seed
```

**3. Open http://localhost:5173/login** and log in as `admin`, with the password `admin`. The first login asks for a new password and sets up MFA, with an authenticator app or a passkey.

| Service     | URL                   | Notes                                                 |
| ----------- | --------------------- | ----------------------------------------------------- |
| Client      | http://localhost:5173 | Served by Vite, reloads when you save                 |
| Server      | http://localhost:3000 | Restarts when you save                                |
| Meilisearch | http://localhost:7700 | The key is `devMasterKey`                             |
| Adminer     | http://localhost:8080 | Database browser, see below                           |

In Adminer, choose the system `PostgreSQL`, the server `postgresql`, the user `dev_user`, the password `devpassword` and the database `ataccotheque_dev`.

### Differences with production

|             | Development                              | Production                        |
| ----------- | ---------------------------------------- | --------------------------------- |
| Client      | Vite, on its own port                    | Static files served by the server |
| API path    | `/`                                      | `/api`                            |
| Cookies     | Also sent over HTTP                      | HTTPS only                        |
| Migrations  | Applied by hand                          | Applied at every start            |
| Seed        | Applied each time you run it             | Only when there is no account yet |

The search goes through the server (`/meili`) in both cases.

## Everyday commands

All of them need `-f docker-compose.dev.yml`. To avoid typing it, run this once per terminal:

```bash
export COMPOSE_FILE=docker-compose.dev.yml
```

```bash
docker compose up -d                  # Start
docker compose logs -f backend        # Follow the logs of the server
docker compose logs -f frontend       # Follow the logs of the client
docker compose restart backend        # Restart the server
docker compose exec backend sh        # Shell in the container of the server
docker compose down                   # Stop, and keep the data
docker compose down -v                # Stop, and DELETE the database and the search index (not the files)
```

The rest of this page assumes that `COMPOSE_FILE` is set. Unset it before using the production Compose file.

## Editor support

Your editor needs the dependencies on your machine, outside of the containers. Install [Bun](https://bun.sh), then run this in both `app/client` and `app/server`:

```bash
bun install
```

The types of the database come from the Prisma schema. Generate them in `app/server`, and again after each change of the schema:

```bash
DATABASE_URL=postgresql://localhost/unused bunx prisma generate
```

With Nix, `nix develop` provides Bun, Node.js, Prisma, PostgreSQL and Meilisearch.

## Common changes

### Adding a page to the client

1. Create the page in `app/client/src/routes/`, or in `routes/admin/` for the administration.
2. Declare its path in `src/App.tsx`. For a restricted page, put it under the `PermissionRoute` with the right permission.
3. Add it to the menu: `src/config/navbarConfig.ts` for public pages, `src/components/admin/sideBar.tsx` for the administration.
4. Call the API with `apiRequest` from `src/services/api.tsx`. It adds the address of the server and the session cookie, and handles expired sessions.

The [client README](../app/client/README.md) lists the existing pages and folders.

### Adding a route to the API

1. Write the handler in `app/server/controllers/`.
2. Declare it in `app/server/routes/`. For a new file, also mount it on `api` in `app.ts`, not on `app`, so that it gets the `/api` prefix in production.
3. Protect it. A route is public unless you add the three middlewares, in this order:

```ts
router.post(
  "/",
  verifyToken, // logged in
  verifyOnboardingCompleted, // password changed and MFA set up
  verifyPerms(AppPermission.MANAGE_PEDAGO), // has the permission
  createLevel,
);
```

Restricting the page in the client is not enough: only the server protects the data. The [server README](../app/server/README.md) describes the existing routes and the security model.

### Adding a permission

1. Add it to `AppPermission` in `app/server/prisma/schema.prisma`, and [create a migration](#changing-the-database-schema).
2. Add it to the `Admin` role in `app/server/prisma/seed.ts`.
3. Add it to `PERMISSIONS` and `PERMISSION_DETAILS` in `app/client/src/config/permissions.ts`.

The seed does not run again on an existing production installation. There, an administrator has to give the new permission to the roles from the Users page.

### Changing the database schema

Edit `app/server/prisma/schema.prisma`, then create a migration with a short description of the change:

```bash
docker compose exec backend bunx prisma migrate dev --name user_add_email
docker compose exec backend bunx prisma generate
docker compose restart backend
```

- **Commit the migration** created in `app/server/prisma/migrations/`.
- **Never edit a migration that is already merged.** It has run on other databases: create a new one instead.
- **Think of existing data.** Production applies migrations automatically at startup. A new required column, for example, needs a default value.
- **Check the backups** if you add or rename a table or a column. The export and the restore are in `app/server/lib/exportService.ts`.

### Changing the default data

`app/server/prisma/seed.ts` creates the default roles and the `admin` account. In development, it can run on a database that already has data, so it must check what exists before creating anything.

### Adding an environment variable

The server reads its environment in a single file, and refuses to start when a variable is missing. For a new one, update:

1. `app/server/config/env.ts`
2. `docker-compose.yml` and `docker-compose.dev.yml`, as well as `.env.example` if its value depends on the installation
3. `nix/modules/nixos.nix` and `nix/tests/package.nix`
4. The table in the [main README](../README.md#configuration)

Do not give it a fallback in the code, and do not read `process.env` anywhere else.

### Adding a dependency

Run this in `app/client` or `app/server`:

```bash
bun add <package>
```

Then:

1. Commit `package.json` and `bun.lock`. The project uses Bun only: do not run `npm install`.
2. Rebuild the containers, with new `node_modules` volumes:

   ```bash
   docker compose up -d --build --renew-anon-volumes
   ```

3. [Update the hash used by Nix](../nix/README.md#updating-dependencies), otherwise CI fails. If you don't have Nix, the hash to copy is in the logs of the failed CI job.

## Testing

### Before pushing

```bash
# Anywhere: format TypeScript, CSS, JSON, YAML, Markdown, shell and Nix files
nix fmt

# In app/server: types
bunx tsc --noEmit

# In app/client: types and production build
bun run build

# In app/client: linter, on the files you changed
bunx eslint src/routes/Search.tsx
```

`bun run lint` checks the whole client, and still reports old errors. Do not add new ones.

### End-to-end scenario

[`nix/tests/e2e.sh`](../nix/tests/e2e.sh) goes through the whole application: login with MFA, upload, validation, search, backup and restore. It is the same on Docker and on NixOS.

It needs `curl`, `jq` and `oathtool`, and an **empty production installation**, because it changes the admin password and creates data:

```bash
unset COMPOSE_FILE
cp .env.example .env
docker compose up -d --build
bash -euo pipefail nix/tests/e2e.sh http://localhost:8099
```

If you add a feature that matters to users, add a step to this scenario.

### With Nix

```bash
nix build -L .#checks.x86_64-linux.package    # Packages and end-to-end scenario, without VM
nix flake check -L                            # Everything, including the NixOS VMs (needs KVM)
```

See [nix/README.md](../nix/README.md#tests).

### Continuous integration

[`ci.yml`](../.github/workflows/ci.yml) runs on every push and pull request:

| Job                  | Checks                                                                    |
| -------------------- | ------------------------------------------------------------------------- |
| Nix / flake          | The flake evaluates, `flake.lock` is up to date, `nix develop` works       |
| Nix / formatting     | `nix fmt` would not change any file                                       |
| Nix / package        | The packages pass the end-to-end scenario, on x86_64 and ARM              |
| Nix / nixos-*        | The NixOS module works in virtual machines, with a local and a remote database |
| Docker / production  | The image passes the end-to-end scenario, and data survives new containers |
| Docker / development | The development containers start, and the login works                     |

## Troubleshooting

**The server stops with `Invalid environment`.** The message lists the variables to fix. After pulling changes, recreate the containers with `docker compose up -d --build`.

**`Cannot find module`, or a new dependency is ignored.** The containers still use their old `node_modules`. Run `docker compose up -d --build --renew-anon-volumes`.

**The server answers with errors about missing tables or columns.** Apply the migrations with `docker compose exec backend bunx prisma migrate dev`, then restart the server.

**TypeScript does not know a new model or field.** Generate the Prisma client again, in the container and [on your machine](#editor-support).

**The search returns an error or misses exams.** Rebuild the index: log in as an administrator, open the console of the browser on http://localhost:5173 and run:

```js
await fetch("http://localhost:3000/pastExam/search/rebuild", { method: "POST", credentials: "include" })
```

**"Trop de tentatives de connexion".** The number of attempts is limited for 15 minutes. Restarting the server resets it: `docker compose restart backend`.

**You lost the password or the MFA of the admin account.** Start again with an empty database: `docker compose down -v`, then follow [Getting started](#getting-started).
