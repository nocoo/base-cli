# base-cli

Shared CLI infrastructure library (`@nocoo/base-cli`) for config management, OAuth loopback login, update checks, version helpers, browser opening, and logging.
Docs: [README](README.md) · [CHANGELOG](CHANGELOG.md) · [Retrospective](Retrospective.md)

## Commands & Pitfalls

- Build: `bun run build` runs `bun build --library src/index.ts --outdir dist` and emits `dist/index.js`, `dist/*.d.ts`, `dist/index.aot.ts`, and `dist/package.json`; `bun run typecheck` runs `bun check --no-script` (excludes `**/*.test.ts`).
- Static Checks: `bun run check` (`bun fmt --check --no-script && bun lint --no-script --max-warnings=0 && bun run typecheck`), `bun run lint` (`bun lint --no-script --max-warnings=0`), `bun run format` (`bun fmt --check --no-script`), and `bun run format:write` (`bun fmt --no-script`); config lives in `bunfig.toml`. Always pass `--no-script` when invoking `bun check`/`bun fmt`/`bun lint` directly to avoid recursing into `package.json` scripts.
- Tests: `bun run test:coverage` runs `bun test` with real loopback OAuth callback tests and LCOV output (`coverage/lcov.info`); requires no production credentials.
- Hooks: enable once per clone with `git config core.hooksPath .githooks`.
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
- `L1 Unit`: aggregate >=90% lines/functions via `coverage/lcov.info` (excludes `**/*.test.ts`, `**/*.d.ts`, `src/index.ts` barrel, and `src/update-command.ts` known gap). Bun 1.5 ignores `/* v8 ignore */` comments and omits `BRF`/`BRH` branch records in LCOV.
- `S1`/`S2`: `@types/node` remains required for `node:*` imports and `NodeJS.ErrnoException` under `lib: ["ES2022"]`. `import/extensions` is enforced by `bun check --no-script` (`NodeNext`), not `bun lint`.
- Local hooks (`.githooks/`): `pre-push` `G1`/`G2` inspect the working tree rather than stdin push refs (`planned` gap).
