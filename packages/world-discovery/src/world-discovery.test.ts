import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { VanillaWorldDiscoveryProvider, duplicateWorldSafely } from './index.js';

describe('VanillaWorldDiscoveryProvider', () => {
  it('discovers vanilla installation and worlds', async () => {
    const appDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mc-cloudsave-appdata-'));
    const savesDir = path.join(appDataDir, '.minecraft', 'saves');
    const worldDir = path.join(savesDir, 'TestWorld');

    await fs.mkdir(worldDir, { recursive: true });
    await fs.writeFile(path.join(worldDir, 'level.dat'), Buffer.from('test'));

    const provider = new VanillaWorldDiscoveryProvider({ appDataDir });

    const installations = await provider.scanInstallations();
    expect(installations).toHaveLength(1);
    const installation = installations[0];
    expect(installation).toBeDefined();

    const worlds = await provider.scanWorlds(installation!.id);
    expect(worlds).toHaveLength(1);
    expect(worlds[0]!.name).toBe('TestWorld');
  });

  it('duplicates world with rename-on-conflict', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mc-cloudsave-duplicate-'));
    const source = path.join(root, 'Original');
    await fs.mkdir(source, { recursive: true });
    await fs.writeFile(path.join(source, 'level.dat'), Buffer.from('test'));

    await fs.mkdir(path.join(root, 'Copy'), { recursive: true });
    await fs.writeFile(path.join(root, 'Copy', 'level.dat'), Buffer.from('exists'));

    const duplicated = await duplicateWorldSafely(source, 'Copy', 'rename-on-conflict');

    expect(duplicated.name).toBe('Copy (1)');
    const copiedLevel = await fs.readFile(path.join(duplicated.path, 'level.dat'), 'utf8');
    expect(copiedLevel).toBe('test');
  });
});
