import type { CloudSaveRef, SyncConflictPolicy, WorldMetadata } from '@mc-cloudsave/domain-core';

export interface SyncUploadInput {
  worldPath: string;
  worldName: string;
  conflictPolicy: SyncConflictPolicy;
  signal?: AbortSignal;
  onProgress?: (progress: number, phase: string) => void;
}

export interface SyncDownloadInput {
  cloudSaveId: string;
  targetDirectory: string;
  targetName: string;
  conflictPolicy: SyncConflictPolicy;
  signal?: AbortSignal;
  onProgress?: (progress: number, phase: string) => void;
}

export interface SyncProvider {
  authenticate(): Promise<boolean>;
  isAuthenticated(): Promise<boolean>;
  listSaves(): Promise<CloudSaveRef[]>;
  uploadWorld(input: SyncUploadInput): Promise<CloudSaveRef>;
  downloadWorld(input: SyncDownloadInput): Promise<WorldMetadata>;
  deleteSave(id: string): Promise<boolean>;
  revoke(): Promise<boolean>;
}
