/// <reference types="vite/client" />

import type { AppConfig, CloudSaveRef, InstallationRef, WorldMetadata } from '@mc-cloudsave/domain-core';

declare global {
  interface Window {
    mcCloudSave: {
      world: {
        listInstallations: () => Promise<InstallationRef[]>;
        listWorlds: (installationId: string) => Promise<WorldMetadata[]>;
        inspectWorld: (worldPath: string, installationId: string) => Promise<WorldMetadata>;
        duplicateWorld: (sourcePath: string, targetName: string) => Promise<WorldMetadata>;
        openLocation: (worldPath: string) => Promise<{ opened: boolean }>;
      };
      sync: {
        authenticate: () => Promise<{ authenticated: boolean }>;
        status: () => Promise<{ authenticated: boolean }>;
        listSaves: () => Promise<CloudSaveRef[]>;
        uploadWorld: (worldPath: string, worldName: string) => Promise<CloudSaveRef>;
        downloadWorld: (cloudSaveId: string, targetDirectory: string, targetName: string) => Promise<WorldMetadata>;
        deleteSave: (cloudSaveId: string) => Promise<{ deleted: boolean }>;
        revoke: () => Promise<{ revoked: boolean }>;
      };
      settings: {
        getConfig: () => Promise<AppConfig>;
        updateConfig: (config: AppConfig) => Promise<AppConfig>;
      };
      auth: {
        getSecretStatus: () => Promise<{ hasStoredTokens: boolean; hasOAuthConfig: boolean }>;
      };
      overlay: {
        toggle: () => Promise<{ visible: boolean }>;
      };
      system: {
        onLog: (callback: (message: string) => void) => () => void;
      };
    };
  }
}

export {};
