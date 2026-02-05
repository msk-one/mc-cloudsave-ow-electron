import { ipcMain, shell } from 'electron';

import {
  appConfigSchema,
  ipcSchemas,
  type CloudSaveRef,
  type WorldMetadata
} from '@mc-cloudsave/domain-core';
import { GoogleDriveSyncProvider } from '@mc-cloudsave/provider-google-drive';
import {
  VanillaWorldDiscoveryProvider,
  duplicateWorldSafely,
  inspectWorldPath,
  openWorldLocation
} from '@mc-cloudsave/world-discovery';

import type { ConfigStore } from '../services/config-store.js';
import type { WindowManager } from '../services/windows.js';

export function registerIpcHandlers(params: {
  configStore: ConfigStore;
  windowManager: WindowManager;
}): void {
  const discoveryProvider = new VanillaWorldDiscoveryProvider();

  let googleProvider: GoogleDriveSyncProvider | null = null;

  const getGoogleProvider = (): GoogleDriveSyncProvider => {
    if (googleProvider) {
      return googleProvider;
    }

    const paths = params.configStore.getPaths();

    googleProvider = new GoogleDriveSyncProvider({
      appDataPath: paths.userDataPath,
      cloudFolderName: 'MCS_worlds',
      oauthConfigPath: paths.oauthConfigPath,
      tokenPath: paths.tokenPath,
      openExternal: async (url) => {
        await shell.openExternal(url);
      },
      inspectWorldPath
    });

    return googleProvider;
  };

  registerHandler('world.listInstallations', ipcSchemas.world.listInstallations.request, ipcSchemas.world.listInstallations.response, async () => {
    return await discoveryProvider.scanInstallations();
  });

  registerHandler('world.listWorlds', ipcSchemas.world.listWorlds.request, ipcSchemas.world.listWorlds.response, async (payload) => {
    return await discoveryProvider.scanWorlds(payload.installationId);
  });

  registerHandler('world.inspectWorld', ipcSchemas.world.inspectWorld.request, ipcSchemas.world.inspectWorld.response, async (payload) => {
    return await inspectWorldPath(payload.worldPath, payload.installationId);
  });

  registerHandler('world.duplicateWorld', ipcSchemas.world.duplicateWorld.request, ipcSchemas.world.duplicateWorld.response, async (payload) => {
    return await duplicateWorldSafely(payload.sourcePath, payload.targetName, payload.conflictPolicy);
  });

  registerHandler('world.openLocation', ipcSchemas.world.openLocation.request, ipcSchemas.world.openLocation.response, async (payload) => {
    const opened = await openWorldLocation(payload.worldPath);
    return { opened };
  });

  registerHandler('sync.authenticate', ipcSchemas.sync.authenticate.request, ipcSchemas.sync.authenticate.response, async () => {
    const authenticated = await getGoogleProvider().authenticate();
    return { authenticated };
  });

  registerHandler('sync.status', ipcSchemas.sync.status.request, ipcSchemas.sync.status.response, async () => {
    const authenticated = await getGoogleProvider().isAuthenticated();
    return { authenticated };
  });

  registerHandler('sync.listSaves', ipcSchemas.sync.listSaves.request, ipcSchemas.sync.listSaves.response, async () => {
    const saves: CloudSaveRef[] = await getGoogleProvider().listSaves();
    return saves;
  });

  registerHandler('sync.uploadWorld', ipcSchemas.sync.uploadWorld.request, ipcSchemas.sync.uploadWorld.response, async (payload) => {
    return await getGoogleProvider().uploadWorld({
      worldPath: payload.worldPath,
      worldName: payload.worldName,
      conflictPolicy: payload.conflictPolicy
    });
  });

  registerHandler('sync.downloadWorld', ipcSchemas.sync.downloadWorld.request, ipcSchemas.sync.downloadWorld.response, async (payload) => {
    const metadata: WorldMetadata = await getGoogleProvider().downloadWorld({
      cloudSaveId: payload.cloudSaveId,
      targetDirectory: payload.targetDirectory,
      targetName: payload.targetName,
      conflictPolicy: payload.conflictPolicy
    });

    return metadata;
  });

  registerHandler('sync.deleteSave', ipcSchemas.sync.deleteSave.request, ipcSchemas.sync.deleteSave.response, async (payload) => {
    const deleted = await getGoogleProvider().deleteSave(payload.cloudSaveId);
    return { deleted };
  });

  registerHandler('sync.revoke', ipcSchemas.sync.revoke.request, ipcSchemas.sync.revoke.response, async () => {
    const revoked = await getGoogleProvider().revoke();
    return { revoked };
  });

  registerHandler('settings.getConfig', ipcSchemas.settings.getConfig.request, ipcSchemas.settings.getConfig.response, async () => {
    return await params.configStore.getConfig();
  });

  registerHandler('settings.updateConfig', ipcSchemas.settings.updateConfig.request, ipcSchemas.settings.updateConfig.response, async (payload) => {
    const parsed = appConfigSchema.parse(payload);
    return await params.configStore.updateConfig(parsed);
  });

  registerHandler('auth.getSecretStatus', ipcSchemas.auth.getSecretStatus.request, ipcSchemas.auth.getSecretStatus.response, async () => {
    return await params.configStore.getSecretStatus();
  });

  ipcMain.handle('overlay.toggle', async () => {
    const visible = params.windowManager.toggleOverlayWindow();
    return { visible };
  });
}

function registerHandler<TInput, TOutput>(
  channel: string,
  requestSchema: { parse: (input: unknown) => TInput },
  responseSchema: { parse: (output: unknown) => TOutput },
  handler: (input: TInput) => Promise<TOutput>
): void {
  ipcMain.handle(channel, async (_event, payload) => {
    const parsedRequest = requestSchema.parse(payload ?? {});
    const response = await handler(parsedRequest);
    return responseSchema.parse(response);
  });
}
