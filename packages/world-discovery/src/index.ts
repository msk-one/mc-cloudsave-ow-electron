import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

import type { InstallationRef, SyncConflictPolicy, WorldMetadata } from '@mc-cloudsave/domain-core';
import { resolveWithin } from '@mc-cloudsave/domain-core';

export interface WorldDiscoveryProvider {
  scanInstallations(): Promise<InstallationRef[]>;
  scanWorlds(installationId: string): Promise<WorldMetadata[]>;
}

export interface VanillaDiscoveryOptions {
  appDataDir?: string;
}

export class VanillaWorldDiscoveryProvider implements WorldDiscoveryProvider {
  private readonly installationId = 'vanilla-default';

  public constructor(private readonly options: VanillaDiscoveryOptions = {}) {}

  public async scanInstallations(): Promise<InstallationRef[]> {
    const appData = this.resolveAppData();
    const savesPath = path.join(appData, '.minecraft', 'saves');

    try {
      const stat = await fs.stat(savesPath);
      if (!stat.isDirectory()) {
        return [];
      }
    } catch {
      return [];
    }

    return [
      {
        id: this.installationId,
        name: 'Vanilla Minecraft',
        launcher: 'vanilla',
        savesPath
      }
    ];
  }

  public async scanWorlds(installationId: string): Promise<WorldMetadata[]> {
    if (installationId !== this.installationId) {
      return [];
    }

    const installation = (await this.scanInstallations())[0];
    if (!installation) {
      return [];
    }

    const entries = await fs.readdir(installation.savesPath, { withFileTypes: true });
    const worlds: WorldMetadata[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }

      const worldPath = path.join(installation.savesPath, entry.name);

      try {
        worlds.push(await inspectWorldPath(worldPath, installation.id));
      } catch {
        // Skip invalid world directories.
      }
    }

    return worlds.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private resolveAppData(): string {
    if (this.options.appDataDir) {
      return this.options.appDataDir;
    }

    const appData = process.env.APPDATA;
    if (appData && appData.trim().length > 0) {
      return appData;
    }

    const home = process.env.USERPROFILE ?? process.env.HOME;
    if (!home) {
      throw new Error('Unable to resolve APPDATA for vanilla world discovery');
    }

    return path.join(home, 'AppData', 'Roaming');
  }
}

export async function inspectWorldPath(worldPath: string, installationId: string): Promise<WorldMetadata> {
  const levelDatPath = path.join(worldPath, 'level.dat');
  const levelDat = await fs.stat(levelDatPath);

  if (!levelDat.isFile()) {
    throw new Error('Invalid world directory: missing level.dat');
  }

  const worldName = path.basename(worldPath);
  const sizeBytes = await calculateDirectorySize(worldPath);
  const hasIcon = await fileExists(path.join(worldPath, 'icon.png'));

  return {
    id: hashString(worldPath),
    name: worldName,
    path: worldPath,
    installationId,
    sizeBytes,
    createdAt: levelDat.birthtime.toISOString(),
    updatedAt: levelDat.mtime.toISOString(),
    hasIcon,
    gameMode: inferGameMode(worldName),
    minecraftVersion: 'unknown'
  };
}

export async function duplicateWorldSafely(
  sourcePath: string,
  targetName: string,
  conflictPolicy: SyncConflictPolicy
): Promise<WorldMetadata> {
  const sourceStats = await fs.stat(sourcePath);
  if (!sourceStats.isDirectory()) {
    throw new Error('Source world path must be a directory');
  }

  const parent = path.dirname(sourcePath);
  const safeName = sanitizeWorldName(targetName);

  let targetPath = resolveWithin(parent, safeName);

  if (await fileExists(targetPath)) {
    if (conflictPolicy === 'overwrite') {
      await fs.rm(targetPath, { recursive: true, force: true });
    } else {
      targetPath = await findAvailableName(parent, safeName);
    }
  }

  await fs.cp(sourcePath, targetPath, { recursive: true, errorOnExist: false });

  const notesFile = path.join(targetPath, 'mc-cloudsave-duplicate.txt');
  await fs.writeFile(notesFile, `Duplicated from ${sourcePath} on ${new Date().toISOString()}\n`, 'utf8');

  return await inspectWorldPath(targetPath, 'vanilla-default');
}

export async function openWorldLocation(worldPath: string): Promise<boolean> {
  const normalized = path.resolve(worldPath);

  if (!(await fileExists(normalized))) {
    return false;
  }

  if (process.platform === 'win32') {
    spawn('explorer.exe', [normalized], {
      detached: true,
      stdio: 'ignore'
    }).unref();
    return true;
  }

  return false;
}

function sanitizeWorldName(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '_').trim();
}

async function findAvailableName(parent: string, baseName: string): Promise<string> {
  let counter = 1;
  let candidate = baseName;

  while (await fileExists(path.join(parent, candidate))) {
    candidate = `${baseName} (${counter})`;
    counter += 1;
  }

  return path.join(parent, candidate);
}

async function calculateDirectorySize(dirPath: string): Promise<number> {
  let total = 0;
  const queue: string[] = [dirPath];

  while (queue.length > 0) {
    const current = queue.pop();
    if (!current) {
      continue;
    }

    const entries = await fs.readdir(current, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        queue.push(fullPath);
      } else if (entry.isFile()) {
        const stat = await fs.stat(fullPath);
        total += stat.size;
      }
    }
  }

  return total;
}

function inferGameMode(worldName: string): 'survival' | 'creative' | 'hardcore' | 'unknown' {
  const normalized = worldName.toLowerCase();
  if (normalized.includes('hardcore') || normalized.includes('hc')) {
    return 'hardcore';
  }

  if (normalized.includes('creative')) {
    return 'creative';
  }

  return 'survival';
}

function hashString(value: string): string {
  return createHash('sha1').update(value).digest('hex');
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}
