# MC Cloud Save - Overwolf Electron Rewrite

Windows-targeted Overwolf Electron rewrite of Minecraft cloud world sync.

## Tech stack
- Overwolf Electron (`@overwolf/ow-electron`)
- React + TypeScript + Vite
- pnpm workspaces monorepo
- Zod-validated IPC contracts
- Google Drive provider abstraction (PKCE flow)

## Workspace layout
- `apps/overwolf-app`
- `packages/domain-core`
- `packages/world-discovery`
- `packages/sync-contracts`
- `packages/provider-google-drive`
- `packages/test-utils`

## Quick start
1. `pnpm install`
2. `pnpm build`
3. `pnpm dev`
4. In `apps/overwolf-app`, run `pnpm start` with Overwolf runtime installed.

## Packaging
- `pnpm --filter @mc-cloudsave/overwolf-app build:ow`

## Notes
- Platform target is Windows for Overwolf compatibility.
- OAuth credentials and tokens are stored in OS app data.
