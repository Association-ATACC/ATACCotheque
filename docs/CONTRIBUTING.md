# Contributing

Thank you for helping ATACCothèque! Reporting a bug, suggesting an idea,
improving the documentation or writing code are all welcome.

To install the project and find your way in the code, see
[DEVELOPMENT.md](DEVELOPMENT.md).

- [Reporting a bug or suggesting an idea](#reporting-a-bug-or-suggesting-an-idea)
- [Reporting a security issue](#reporting-a-security-issue)
- [Contributing code](#contributing-code)
- [Commit messages](#commit-messages)
- [Code guidelines](#code-guidelines)
- [Pull requests](#pull-requests)

## Reporting a bug or suggesting an idea

[Open an issue](https://github.com/Association-ATACC/ATACCotheque/issues),
after checking that it does not exist yet.

For a bug, tell us:

- what you did, what you expected and what happened instead
- how you run the project: Docker, NixOS or development
- the error messages, from the console of the browser or from
  `docker compose logs backend`

Remove passwords, keys and personal data from the logs and screenshots.

## Reporting a security issue

Do not open a public issue. Write to
[association.atacc@gmail.com](mailto:association.atacc@gmail.com) with the
steps to reproduce the problem.

## Contributing code

1. **Start from an issue.** Open one if needed, and say that you are working
   on it. For a large change, wait for an answer before writing the code.

2. **Create a branch** from the default branch. If you cannot push to the
   repository, fork it first.

   | Prefix      | Use                    | Example                 |
   | ----------- | ---------------------- | ----------------------- |
   | `feat/`     | New feature            | `feat/exam-search`      |
   | `fix/`      | Bug fix                | `fix/login-redirect`    |
   | `docs/`     | Documentation          | `docs/backups`          |
   | `refactor/` | No change in behaviour | `refactor/path-helpers` |

3. **Make your change**, following the [code guidelines](#code-guidelines).
   [Common changes](DEVELOPMENT.md#common-changes) explains step by step how
   to add a page, a route, a migration or a dependency.

4. **Test it**, with the
   [checks to run before pushing](DEVELOPMENT.md#before-pushing).

5. **Open a [pull request](#pull-requests).**

## Commit messages

They follow [Conventional Commits](https://www.conventionalcommits.org):

```
<type>[(scope)]: <description>

[why the change is needed, if it is not obvious]
```

| Type       | Use                             | Example                              |
| ---------- | ------------------------------- | ------------------------------------ |
| `feat`     | New feature                     | `feat(auth): add passkey login`      |
| `fix`      | Bug fix                         | `fix: correct the exam preview`      |
| `docs`     | Documentation                   | `docs: describe the backups`         |
| `style`    | Formatting only                 | `style: format the controllers`      |
| `refactor` | No change in behaviour          | `refactor: extract the path helpers` |
| `test`     | Tests                           | `test: cover the restore`            |
| `chore`    | Maintenance, dependency updates | `chore: update Prisma`               |

Write the description in English, in the imperative, without a capital or a
final period.

A change that forces administrators to do something when they update is a
**breaking change**. Mark it with `!` and explain what to do:

```
refactor!: require every environment variable

BREAKING CHANGE: UPLOAD_DIR is removed, use FILES_DIR instead.
```

## Code guidelines

**Everywhere**

- Write names, comments and documentation in English. Text shown to users,
  including API errors, is in French.
- Format your changes with `nix fmt`. It covers the whole repository, and CI
  fails if a file is not formatted.
- Keep a pull request to one subject. Leave unrelated reformatting out of it.
- Never commit a secret, a `.env` file, a backup or real user data. Backups
  contain password hashes and MFA secrets.

**Client** ([README](../app/client/README.md))

- Reuse the components of `src/components/ui` before creating new ones.
- Never put a secret in the client: everything in it is public.
- Check your page on a small screen, and in light and dark mode.

**Server** ([README](../app/server/README.md))

- Check every input, and the permissions on every route that is not public.
- Save file paths with `toStoredPath` and read them with `resolveStoredPath`,
  from `utils/storedPath.ts`. They keep backups portable and block access to
  other files.
- Read the environment from `config/env.ts` only.

**Docker and Nix** ([README](../nix/README.md))

- Both are supported: a change to the configuration must work with each of
  them.

## Pull requests

Give it a title that follows the [commit convention](#commit-messages): it
becomes the commit message when the pull request is squashed. In the
description, include:

- what changes and why
- the issue it closes, for example `Fixes #42`
- how you tested it
- a screenshot, if the interface changes

Before asking for a review, check that:

- [ ] the project still builds, and you tried the change yourself
- [ ] the migration is committed, if the database schema changes
- [ ] the Nix hash is updated, if `bun.lock` changes
- [ ] the documentation is up to date
- [ ] CI passes

A pull request needs at least one approval. Answer every comment, and keep
your branch up to date with the default branch. Delete it once merged.
