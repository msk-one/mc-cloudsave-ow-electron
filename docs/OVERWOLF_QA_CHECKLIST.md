# Overwolf QA Checklist (Baseline)

## Startup and packaging
- [ ] App starts with `ow-electron .` from `apps/overwolf-app`.
- [ ] `pnpm --filter @mc-cloudsave/overwolf-app build` succeeds.
- [ ] `pnpm --filter @mc-cloudsave/overwolf-app build:ow` generates installer artifacts.

## Windows behavior
- [ ] Desktop window loads and remains responsive.
- [ ] Overlay scaffold toggle works via IPC.
- [ ] App does not crash when Overwolf runtime packages are not available.

## Overwolf packages
- [ ] `overwolf.packages` includes `overlay` and `gep`.
- [ ] Overlay package readiness event logged.
- [ ] GEP package readiness event logged.

## Security
- [ ] Context isolation enabled in BrowserWindow.
- [ ] Renderer has no direct Node access.
- [ ] IPC requests/responses validated against zod schemas.
- [ ] ZIP extraction path traversal protection tested.

## Sync and storage
- [ ] OAuth config and tokens are stored under app data, not repository.
- [ ] Google authentication can be started via external browser flow.
- [ ] Upload/download operations respect conflict policy defaults.

## Regression
- [ ] Unit tests for path normalization and zip-slip run green.
- [ ] World discovery and duplicate tests run green.
