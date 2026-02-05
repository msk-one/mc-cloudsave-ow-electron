# Architecture Overview

## Monorepo packages
- `apps/overwolf-app`: Overwolf Electron desktop + overlay scaffold app.
- `packages/domain-core`: shared types, zod schemas, secure path/archive utilities.
- `packages/world-discovery`: vanilla world detection and local operations.
- `packages/sync-contracts`: sync provider interface and operation contracts.
- `packages/provider-google-drive`: Google Drive PKCE provider implementation.
- `packages/test-utils`: shared test helpers.

## IPC namespaces
- `world.*`
- `sync.*`
- `auth.*`
- `settings.*`

All IPC payloads are validated in preload and main process.

## Reliability controls
- Path traversal defense in extraction path resolution.
- Structured logs with correlation IDs.
- Retry wrapper for transient cloud API calls.
- Config/secrets persist in OS app-data path.
