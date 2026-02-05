import { promises as fs } from 'node:fs';
import path from 'node:path';

import { app as electronApp } from 'electron';

import { appConfigSchema, type AppConfig } from '@mc-cloudsave/domain-core';

const DEFAULT_CONFIG: AppConfig = {
  cloudFolderName: 'MCS_worlds',
  defaultConflictPolicy: 'rename-on-conflict',
  googleOAuth: {
    clientId: '',
    clientSecret: '',
    redirectHost: '127.0.0.1',
    redirectPort: 8976,
    scopes: ['https://www.googleapis.com/auth/drive.file']
  }
};

export interface AppPaths {
  userDataPath: string;
  configPath: string;
  oauthConfigPath: string;
  tokenPath: string;
}

export class ConfigStore {
  private readonly paths: AppPaths;

  public constructor() {
    const userDataPath = electronApp.getPath('userData');
    const configPath = path.join(userDataPath, 'config', 'app-config.json');
    const oauthConfigPath = path.join(userDataPath, 'secrets', 'google-oauth.json');
    const tokenPath = path.join(userDataPath, 'secrets', 'google-token.json');

    this.paths = {
      userDataPath,
      configPath,
      oauthConfigPath,
      tokenPath
    };
  }

  public getPaths(): AppPaths {
    return this.paths;
  }

  public async initialize(): Promise<void> {
    await fs.mkdir(path.dirname(this.paths.configPath), { recursive: true });
    await fs.mkdir(path.dirname(this.paths.oauthConfigPath), { recursive: true });

    if (!(await this.exists(this.paths.configPath))) {
      await fs.writeFile(this.paths.configPath, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf8');
    }

    if (!(await this.exists(this.paths.oauthConfigPath))) {
      await fs.writeFile(this.paths.oauthConfigPath, JSON.stringify(DEFAULT_CONFIG.googleOAuth, null, 2), 'utf8');
    }
  }

  public async getConfig(): Promise<AppConfig> {
    const raw = await fs.readFile(this.paths.configPath, 'utf8');
    return appConfigSchema.parse(JSON.parse(raw));
  }

  public async updateConfig(nextConfig: AppConfig): Promise<AppConfig> {
    const parsed = appConfigSchema.parse(nextConfig);
    await fs.writeFile(this.paths.configPath, JSON.stringify(parsed, null, 2), 'utf8');

    await fs.writeFile(this.paths.oauthConfigPath, JSON.stringify(parsed.googleOAuth, null, 2), 'utf8');

    return parsed;
  }

  public async getSecretStatus(): Promise<{ hasStoredTokens: boolean; hasOAuthConfig: boolean }> {
    return {
      hasStoredTokens: await this.exists(this.paths.tokenPath),
      hasOAuthConfig: await this.exists(this.paths.oauthConfigPath)
    };
  }

  private async exists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }
}
