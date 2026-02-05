export type LauncherKind = 'vanilla';

export interface InstallationRef {
  id: string;
  name: string;
  launcher: LauncherKind;
  savesPath: string;
}

export interface WorldRef {
  id: string;
  name: string;
  path: string;
  installationId: string;
}

export interface WorldMetadata extends WorldRef {
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
  hasIcon: boolean;
  gameMode: 'survival' | 'creative' | 'hardcore' | 'unknown';
  minecraftVersion: string;
}

export type SyncConflictPolicy = 'rename-on-conflict' | 'overwrite';

export interface CloudSaveRef {
  id: string;
  worldName: string;
  provider: 'google-drive';
  sizeBytes: number;
  uploadedAt: string;
  checksumSha256: string;
  metadata: Record<string, unknown>;
}

export interface OperationProgress {
  operationId: string;
  phase: string;
  completed: number;
  total: number;
  message?: string;
}

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret?: string | undefined;
  redirectHost: string;
  redirectPort: number;
  scopes: string[];
}

export interface AppConfig {
  cloudFolderName: string;
  defaultConflictPolicy: SyncConflictPolicy;
  googleOAuth: GoogleOAuthConfig;
}

export interface LocalSecretPaths {
  appDataPath: string;
  secretsFilePath: string;
}
