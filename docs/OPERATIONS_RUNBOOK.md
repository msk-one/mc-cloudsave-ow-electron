# Operations Runbook

## Local setup
1. Install Node.js 20+ and pnpm 9.
2. From repository root: `pnpm install`.
3. Build all packages: `pnpm build`.

## Development workflow
1. Start renderer + main watch: `pnpm dev`.
2. In separate shell from `apps/overwolf-app`: `pnpm start` (requires Overwolf runtime).

## Build and package
1. Build application: `pnpm --filter @mc-cloudsave/overwolf-app build`.
2. Package installer: `pnpm --filter @mc-cloudsave/overwolf-app build:ow`.

## Release gates
1. `pnpm lint`
2. `pnpm typecheck`
3. `pnpm test`
4. `pnpm validate:release`

## Incident handling
- Authentication failures: verify `google-oauth.json` under app data path.
- Upload/download failures: inspect structured logs in app console output.
- Corrupted downloads: checksum mismatch blocks extraction.
