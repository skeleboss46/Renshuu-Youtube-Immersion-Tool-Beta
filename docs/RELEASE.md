# Release process

1. Update matching versions in `manifest.json`, `package.json`, the options-page badge, README, and changelog.
2. Run `pnpm install --frozen-lockfile`.
3. Run `pnpm test`.
4. Run `pnpm build`.
5. Inspect the generated file list and scan it for credentials.
6. Extract the ZIP and complete [TESTING.md](TESTING.md) against the extracted build.
7. Share the ZIP with the version and known limitations; do not share the development directory.

The builder copies an explicit allowlist. New runtime files must be added to `scripts/build-release.ps1`; they are intentionally not included automatically.
