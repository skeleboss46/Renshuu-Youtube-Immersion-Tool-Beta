# Release process

1. Update matching versions in `manifest.json`, `package.json`, the options-page badge, README, and changelog.
2. Run `pnpm build` or `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-release.ps1`.
3. Inspect the generated file list and scan it for credentials.
4. Extract the ZIP and complete [TESTING.md](TESTING.md) against the extracted build.
5. Share the ZIP with the version and known limitations; do not share the development directory.

The builder copies an explicit allowlist. New runtime files must be added to `scripts/build-release.ps1`; they are intentionally not included automatically.
