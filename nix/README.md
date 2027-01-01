# ATACCothèque with Nix

```
flake.nix
nix/
├── packages/
│   ├── backend.nix             # API, migrations and seed
│   ├── frontend.nix            # Static files
│   ├── fetch-bun-modules.nix   # node_modules from bun.lock
│   ├── mdformat-nixfmt/        # Used by nix fmt, for Nix in Markdown
│   └── mdformat-shfmt.nix      # Used by nix fmt, for shell in Markdown
├── modules/nixos.nix           # services.ataccotheque
├── tests/
│   ├── e2e.sh                  # Scenario shared by all the tests
│   ├── formatting.nix          # Every file is formatted
│   ├── package.nix             # Packages alone, in the build sandbox
│   └── nixos/                  # Module, in virtual machines
├── shell.nix                   # nix develop
└── treefmt.nix                 # nix fmt
```

## Installation on NixOS

```nix
{
  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";
    ataccotheque.url = "github:Association-ATACC/ATACCotheque";
  };

  outputs = { nixpkgs, ataccotheque, ... }: {
    nixosConfigurations.server = nixpkgs.lib.nixosSystem {
      system = "x86_64-linux";
      modules = [
        ./configuration.nix
        ataccotheque.nixosModules.default
        {
          services.ataccotheque = {
            enable = true;
            domain = "exams.example.org";
            jwtSecretFile = "/run/secrets/ataccotheque-jwt";
            meilisearch.masterKeyFile = "/run/secrets/meilisearch-master-key";
          };
        }
      ];
    };
  };
}
```

This also sets up PostgreSQL and Meilisearch on the same machine. Generate
both secrets with `openssl rand -hex 32` and keep them out of the Nix store:
use sops-nix, agenix, or a plain file readable by root.

**First login:** the first start creates the account `admin` with the password
`admin`. Log in right away to change the password and set up a passkey or 2FA,
before exposing the service.

### HTTPS

Browsers only send the session cookie over HTTPS. Any reverse proxy works:
forward everything to port 3000 and allow large uploads. With Caddy:

```nix
services.caddy = {
  enable = true;
  virtualHosts."exams.example.org".extraConfig =
    "reverse_proxy 127.0.0.1:3000";
};
```

With nginx, raise `client_max_body_size` (1 MB by default): the server already
enforces its own limits.

### Remote database and Meilisearch

```nix
services.ataccotheque = {
  database = {
    createLocally = false;
    # postgresql://user:password@db.example.org:5432/ataccotheque
    urlFile = "/run/secrets/ataccotheque-database-url";
    # Or, when the URL has no password:
    # url = "postgresql://ataccotheque@db.example.org/ataccotheque";
  };
  meilisearch = {
    createLocally = false;
    url = "https://search.example.org";
  };
};
```

### Options

All under `services.ataccotheque`. See [modules/nixos.nix](modules/nixos.nix)
for the full descriptions.

| Option                                         | Default                           |
| ---------------------------------------------- | --------------------------------- |
| `domain`                                       | required                          |
| `jwtSecretFile`                                | required                          |
| `meilisearch.masterKeyFile`                    | required                          |
| `host`, `port`, `openFirewall`                 | `127.0.0.1`, `3000`, `false`      |
| `user`, `group`                                | `ataccotheque`                    |
| `dataDir`                                      | `/var/lib/ataccotheque`           |
| `filesDir`, `exportDir`                        | `files` and `export` in `dataDir` |
| `database.createLocally`                       | `true`                            |
| `database.name`, `database.user`               | `ataccotheque`                    |
| `database.url`, `database.urlFile`             | local unix socket, `null`         |
| `meilisearch.createLocally`, `meilisearch.url` | `true`, `http://localhost:7700`   |
| `settings`                                     | extra environment variables       |
| `environmentFile`                              | `null`                            |
| `package`, `frontendPackage`                   | packages of this flake            |

## Tests

```bash
nix flake check -L                         # everything, needs KVM
nix build -L .#checks.x86_64-linux.package # packages alone, no VM
nix build -L .#checks.x86_64-linux.nixos-local
nix build -L .#checks.x86_64-linux.nixos-remote-database
```

## Maintenance

### Updating dependencies

When `bun.lock` changes, the `hash` of `nodeModules` must change too, in
`packages/backend.nix` or `packages/frontend.nix`:

1. Replace it with `lib.fakeHash`.
2. Run `nix build .#backend` (or `.#frontend`).
3. Copy the hash that Nix prints.

If you forget, a machine that already has the old dependencies silently keeps
using them.

### Prisma

Migrations run with the Prisma CLI of nixpkgs, not the one of `bun.lock`,
because it must have the same version as its engine. Keep both on the same
major version.
