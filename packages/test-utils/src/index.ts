import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export async function createTempDir(prefix: string): Promise<string> {
  return await fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

export async function createVanillaWorld(baseSavesDir: string, worldName: string): Promise<string> {
  const worldPath = path.join(baseSavesDir, worldName);
  await fs.mkdir(worldPath, { recursive: true });
  await fs.writeFile(path.join(worldPath, 'level.dat'), Buffer.from('dummy-level-dat'));
  await fs.mkdir(path.join(worldPath, 'region'), { recursive: true });
  await fs.writeFile(path.join(worldPath, 'region', 'r.0.0.mca'), Buffer.from('dummy-region'));
  return worldPath;
}
