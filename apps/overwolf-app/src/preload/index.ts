import { contextBridge, ipcRenderer } from 'electron';

import { ipcSchemas, type AppConfig } from '@mc-cloudsave/domain-core';

const invokeValidated = async <TRequest, TResponse>(
  channel: string,
  requestSchema: { parse: (input: unknown) => TRequest },
  responseSchema: { parse: (input: unknown) => TResponse },
  payload: unknown
): Promise<TResponse> => {
  const validatedRequest = requestSchema.parse(payload);
  const raw = await ipcRenderer.invoke(channel, validatedRequest);
  return responseSchema.parse(raw);
};

const api = {
  world: {
    listInstallations: async () => await invokeValidated(
      'world.listInstallations',
      ipcSchemas.world.listInstallations.request,
      ipcSchemas.world.listInstallations.response,
      {}
    ),
    listWorlds: async (installationId: string) => await invokeValidated(
      'world.listWorlds',
      ipcSchemas.world.listWorlds.request,
      ipcSchemas.world.listWorlds.response,
      { installationId }
    ),
    inspectWorld: async (worldPath: string, installationId: string) => await invokeValidated(
      'world.inspectWorld',
      ipcSchemas.world.inspectWorld.request,
      ipcSchemas.world.inspectWorld.response,
      { worldPath, installationId }
    ),
    duplicateWorld: async (sourcePath: string, targetName: string) => await invokeValidated(
      'world.duplicateWorld',
      ipcSchemas.world.duplicateWorld.request,
      ipcSchemas.world.duplicateWorld.response,
      { sourcePath, targetName, conflictPolicy: 'rename-on-conflict' }
    ),
    openLocation: async (worldPath: string) => await invokeValidated(
      'world.openLocation',
      ipcSchemas.world.openLocation.request,
      ipcSchemas.world.openLocation.response,
      { worldPath }
    )
  },
  sync: {
    authenticate: async () => await invokeValidated(
      'sync.authenticate',
      ipcSchemas.sync.authenticate.request,
      ipcSchemas.sync.authenticate.response,
      { provider: 'google-drive' }
    ),
    status: async () => await invokeValidated(
      'sync.status',
      ipcSchemas.sync.status.request,
      ipcSchemas.sync.status.response,
      { provider: 'google-drive' }
    ),
    listSaves: async () => await invokeValidated(
      'sync.listSaves',
      ipcSchemas.sync.listSaves.request,
      ipcSchemas.sync.listSaves.response,
      { provider: 'google-drive' }
    ),
    uploadWorld: async (worldPath: string, worldName: string) => await invokeValidated(
      'sync.uploadWorld',
      ipcSchemas.sync.uploadWorld.request,
      ipcSchemas.sync.uploadWorld.response,
      {
        provider: 'google-drive',
        worldPath,
        worldName,
        conflictPolicy: 'rename-on-conflict'
      }
    ),
    downloadWorld: async (cloudSaveId: string, targetDirectory: string, targetName: string) => await invokeValidated(
      'sync.downloadWorld',
      ipcSchemas.sync.downloadWorld.request,
      ipcSchemas.sync.downloadWorld.response,
      {
        provider: 'google-drive',
        cloudSaveId,
        targetDirectory,
        targetName,
        conflictPolicy: 'rename-on-conflict'
      }
    ),
    deleteSave: async (cloudSaveId: string) => await invokeValidated(
      'sync.deleteSave',
      ipcSchemas.sync.deleteSave.request,
      ipcSchemas.sync.deleteSave.response,
      { provider: 'google-drive', cloudSaveId }
    ),
    revoke: async () => await invokeValidated(
      'sync.revoke',
      ipcSchemas.sync.revoke.request,
      ipcSchemas.sync.revoke.response,
      { provider: 'google-drive' }
    )
  },
  settings: {
    getConfig: async () => await invokeValidated(
      'settings.getConfig',
      ipcSchemas.settings.getConfig.request,
      ipcSchemas.settings.getConfig.response,
      {}
    ),
    updateConfig: async (config: AppConfig) => await invokeValidated(
      'settings.updateConfig',
      ipcSchemas.settings.updateConfig.request,
      ipcSchemas.settings.updateConfig.response,
      config
    )
  },
  auth: {
    getSecretStatus: async () => await invokeValidated(
      'auth.getSecretStatus',
      ipcSchemas.auth.getSecretStatus.request,
      ipcSchemas.auth.getSecretStatus.response,
      {}
    )
  },
  overlay: {
    toggle: async (): Promise<{ visible: boolean }> => {
      return await ipcRenderer.invoke('overlay.toggle');
    }
  },
  system: {
    onLog: (callback: (message: string) => void): (() => void) => {
      const listener = (_event: unknown, message: string) => callback(message);
      ipcRenderer.on('system.log', listener);
      return () => {
        ipcRenderer.off('system.log', listener);
      };
    }
  }
};

contextBridge.exposeInMainWorld('mcCloudSave', api);
