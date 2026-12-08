# base-cli

Shared CLI infrastructure library (`@nocoo/base-cli`) for config management, OAuth loopback login, update checks, version helpers, browser opening, and logging.
Docs: [README](README.md) · [CHANGELOG](CHANGELOG.md) · [Retrospective](Retrospective.md)

## Commands & Pitfalls

- Build: `bun run build` emits `dist/` and `.d.ts`; `bun run typecheck` excludes `**/*.test.ts` and produces no publishable artifact.
- Tests: `bun run test:coverage` runs real loopback OAuth callback tests and requires no production credentials.
- Release: `bun run release --dry-run` previews bump/changelog; `scripts/release.ts` omits `build` and passes `--no-verify` — fix both before publishing.

## Invariants

- Packaging: publish compiled `dist/` with `.d.ts` (`files: ["dist"]`), never `src/`; keep `dist/` gitignored and verify build output before publishing.
- Config security: `ConfigManager` must preserve file mode `0600`; consumers own their config directories and credentials.
- OAuth loopback: bind callbacks to loopback only, verify state nonces, escape reflected HTML, and preserve localhost-to-IPv4 fallback.
- Testability: preserve DI for browser opening, token persistence, and login URL config; tests must never log into real services.
- Release: `package.json` owns version (`v` prefix); never publish commits absent from `origin/main`; verify via `npm view @nocoo/base-cli version` and GitHub.

## Quality Exceptions

Follows `system1-quality` ([quality-slots.yml](.github/workflows/quality-slots.yml); `quality / Z1: Gate` required on `main`; no CD, local `npm publish` only).

- `L2 Runtime`: `N/A` (not a Worker); `L3 Integration`: `N/A` (loopback HTTP in `L1`); `L4 E2E`: `N/A` (no browser UI); `P1 Package`: `planned` (pack/publint).
- `L1 Unit`: >=90% stmts/funcs/lines, >=85% branches (`vitest.config.ts` excludes `scripts/**`, `src/index.ts` barrel, and `src/update-command.ts` known gap).
- Local hooks (`.husky/`, via `prepare`): `pre-push` `G1`/`G2` inspect the working tree rather than stdin push refs (`planned` gap).
