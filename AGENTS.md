# Poker Coach

## First Run

1. Use Node 22.13+ and local PostgreSQL tools as a non-root user.
2. Run `npm ci --prefix packages/backend`.
3. Run `npm ci --prefix packages/frontend`.
4. Run `node tests/demo.mjs` for the disposable local demo.

See [README.md](README.md) for recovery and the development setup.

## Development

- The React client lives in `packages/frontend`. Express and Prisma live in `packages/backend`.
- Use the isolated demo for tests. Keep its identity fixture outside normal builds.
- Keep credentials in package-specific `.env.local` files. Never seed a shared database for QA.
- Check both builds, frontend lint, curriculum tests and `node tests/demo.mjs --test` for journey changes.
- Update [FORET.md](FORET.md) when behavior changes.
