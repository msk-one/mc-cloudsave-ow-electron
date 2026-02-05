import { createHash, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { createReadStream, createWriteStream } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';

import {
  extractZipSafely,
  sha256File,
  StructuredLogger,
  type CloudSaveRef,
  type LogContext,
  type SyncConflictPolicy,
  type WorldMetadata,
  zipDirectory
} from '@mc-cloudsave/domain-core';
import type { SyncDownloadInput, SyncProvider, SyncUploadInput } from '@mc-cloudsave/sync-contracts';
import { OAuth2Client } from 'google-auth-library';
import type { Credentials } from 'google-auth-library';
import { google } from 'googleapis';

export interface GoogleDriveProviderOptions {
  appDataPath: string;
  cloudFolderName: string;
  oauthConfigPath: string;
  tokenPath: string;
  openExternal: (url: string) => Promise<void>;
  inspectWorldPath: (worldPath: string, installationId: string) => Promise<WorldMetadata>;
}

interface OAuthConfig {
  clientId: string;
  clientSecret?: string;
  redirectHost: string;
  redirectPort: number;
  scopes: string[];
}

type StoredToken = Credentials;

const DEFAULT_RETRY_DELAYS_MS = [200, 400, 800];

export class GoogleDriveSyncProvider implements SyncProvider {
  private oauthClient: OAuth2Client | null = null;
  private folderIdCache: string | null = null;
  private readonly logContext: LogContext;

  public constructor(private readonly options: GoogleDriveProviderOptions) {
    this.logContext = StructuredLogger.createContext('GoogleDriveSyncProvider');
  }

  public async authenticate(): Promise<boolean> {
    const oauthConfig = await this.readOAuthConfig();

    this.oauthClient = this.buildOAuthClient(oauthConfig);

    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = toS256Challenge(codeVerifier);

    const redirectUri = `http://${oauthConfig.redirectHost}:${oauthConfig.redirectPort}/oauth/callback`;

    const authUrl = this.oauthClient.generateAuthUrl({
      access_type: 'offline',
      scope: oauthConfig.scopes,
      prompt: 'consent',
      code_challenge_method: 'S256' as never,
      code_challenge: codeChallenge,
      redirect_uri: redirectUri
    });

    const authorizationCode = await this.waitForAuthorizationCode({
      host: oauthConfig.redirectHost,
      port: oauthConfig.redirectPort,
      openExternal: this.options.openExternal,
      authUrl
    });

    const tokenResponse = await this.oauthClient.getToken({
      code: authorizationCode,
      codeVerifier,
      redirect_uri: redirectUri
    });

    if (!tokenResponse.tokens.access_token && !tokenResponse.tokens.refresh_token) {
      return false;
    }

    this.oauthClient.setCredentials(tokenResponse.tokens);
    await this.persistToken(tokenResponse.tokens);

    StructuredLogger.log('info', this.logContext, 'Authentication completed');
    return true;
  }

  public async isAuthenticated(): Promise<boolean> {
    try {
      const oauthClient = await this.getOAuthClient();
      const token = await this.readStoredToken();
      if (!token) {
        return false;
      }

      oauthClient.setCredentials(token);

      if (token.expiry_date && Date.now() > token.expiry_date && token.refresh_token) {
        const refreshResult = await oauthClient.refreshAccessToken();
        oauthClient.setCredentials(refreshResult.credentials);
        await this.persistToken(refreshResult.credentials);
      }

      return Boolean(oauthClient.credentials.access_token || oauthClient.credentials.refresh_token);
    } catch {
      return false;
    }
  }

  public async listSaves(): Promise<CloudSaveRef[]> {
    const drive = await this.getDrive();
    const folderId = await this.ensureCloudFolder(drive);

    const response = await retry(async () =>
      await drive.files.list({
        q: `'${folderId}' in parents and mimeType='application/zip' and trashed=false`,
        fields: 'files(id,name,size,modifiedTime,appProperties)'
      })
    );

    const files = response.data.files ?? [];
    const saves: CloudSaveRef[] = [];

    for (const file of files) {
      if (!file.id || !file.name) {
        continue;
      }

      saves.push({
        id: file.id,
        worldName: parseWorldName(file.name),
        provider: 'google-drive',
        sizeBytes: Number(file.size ?? 0),
        uploadedAt: new Date(file.modifiedTime ?? Date.now()).toISOString(),
        checksumSha256: file.appProperties?.checksumSha256 ?? '',
        metadata: {
          originalFileName: file.name
        }
      });
    }

    return saves.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  public async uploadWorld(input: SyncUploadInput): Promise<CloudSaveRef> {
    const drive = await this.getDrive();
    const folderId = await this.ensureCloudFolder(drive);

    ensureNotAborted(input.signal);

    const operationId = randomBytes(8).toString('hex');
    const tmpZip = path.join(os.tmpdir(), `mc-cloudsave-${operationId}.zip`);

    try {
      input.onProgress?.(0.1, 'compressing');
      await zipDirectory(input.worldPath, tmpZip, input.signal);

      ensureNotAborted(input.signal);

      const checksumSha256 = await sha256File(tmpZip);
      input.onProgress?.(0.45, 'preparing-upload');

      if (input.conflictPolicy === 'overwrite') {
        await this.deleteConflictingByName(drive, folderId, input.worldName);
      }

      const fileName = `${sanitize(input.worldName)}_${Date.now()}.zip`;
      const createResponse = await retry(async () =>
        await drive.files.create({
          requestBody: {
            name: fileName,
            parents: [folderId],
            appProperties: {
              checksumSha256,
              worldName: input.worldName
            }
          },
          media: {
            mimeType: 'application/zip',
            body: createReadStream(tmpZip)
          },
          fields: 'id,name,size,modifiedTime,appProperties'
        })
      );

      ensureNotAborted(input.signal);
      input.onProgress?.(1, 'done');

      const file = createResponse.data;
      if (!file.id || !file.name) {
        throw new Error('Drive upload returned an invalid file response');
      }

      return {
        id: file.id,
        worldName: input.worldName,
        provider: 'google-drive',
        sizeBytes: Number(file.size ?? 0),
        uploadedAt: new Date(file.modifiedTime ?? Date.now()).toISOString(),
        checksumSha256,
        metadata: {
          originalFileName: file.name,
          folderId
        }
      };
    } finally {
      await fs.rm(tmpZip, { force: true });
    }
  }

  public async downloadWorld(input: SyncDownloadInput): Promise<WorldMetadata> {
    const drive = await this.getDrive();
    const tmpZip = path.join(os.tmpdir(), `mc-cloudsave-dl-${Date.now()}-${randomBytes(4).toString('hex')}.zip`);

    ensureNotAborted(input.signal);

    const save = await this.getSaveById(input.cloudSaveId);

    if (!save) {
      throw new Error(`Cloud save ${input.cloudSaveId} was not found`);
    }

    let targetDir = path.join(input.targetDirectory, sanitize(input.targetName));

    if (await fileExists(targetDir)) {
      if (input.conflictPolicy === 'overwrite') {
        await fs.rm(targetDir, { recursive: true, force: true });
      } else {
        targetDir = await nextAvailableDirectory(input.targetDirectory, sanitize(input.targetName));
      }
    }

    await fs.mkdir(path.dirname(tmpZip), { recursive: true });

    try {
      input.onProgress?.(0.2, 'downloading');

      await new Promise<void>((resolve, reject) => {
        const output = createWriteStream(tmpZip, { flags: 'w' });
        output.on('error', reject);
        output.on('close', resolve);

        drive.files
          .get({ fileId: input.cloudSaveId, alt: 'media' }, { responseType: 'stream' })
          .then((response) => {
            response.data.on('error', reject);
            response.data.pipe(output);
          })
          .catch(reject);
      });

      ensureNotAborted(input.signal);

      input.onProgress?.(0.6, 'verifying');
      const checksum = await sha256File(tmpZip);
      if (save.checksumSha256 && save.checksumSha256 !== checksum) {
        throw new Error('Downloaded file checksum mismatch');
      }

      input.onProgress?.(0.8, 'extracting');
      await extractZipSafely(tmpZip, targetDir, input.signal);

      ensureNotAborted(input.signal);

      input.onProgress?.(1, 'done');
      return await this.options.inspectWorldPath(targetDir, 'vanilla-default');
    } finally {
      await fs.rm(tmpZip, { force: true });
    }
  }

  public async deleteSave(id: string): Promise<boolean> {
    const drive = await this.getDrive();

    await retry(async () => {
      await drive.files.delete({ fileId: id });
    });

    return true;
  }

  public async revoke(): Promise<boolean> {
    const oauthClient = await this.getOAuthClient();
    const token = await this.readStoredToken();

    const accessToken = token?.access_token ?? undefined;
    if (accessToken) {
      await oauthClient.revokeToken(accessToken);
    }

    await fs.rm(this.options.tokenPath, { force: true });
    this.oauthClient = null;
    this.folderIdCache = null;

    return true;
  }

  private async getOAuthClient(): Promise<OAuth2Client> {
    if (this.oauthClient) {
      return this.oauthClient;
    }

    const oauthConfig = await this.readOAuthConfig();
    const client = this.buildOAuthClient(oauthConfig);
    const token = await this.readStoredToken();

    if (token) {
      client.setCredentials(token);
    }

    this.oauthClient = client;
    return client;
  }

  private async getDrive() {
    const client = await this.getOAuthClient();
    return google.drive({ version: 'v3', auth: client });
  }

  private async ensureCloudFolder(drive: ReturnType<typeof google.drive>): Promise<string> {
    if (this.folderIdCache) {
      return this.folderIdCache;
    }

    const existing = await retry(async () =>
      await drive.files.list({
        q: `name='${this.options.cloudFolderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
        fields: 'files(id,name)'
      })
    );

    const match = existing.data.files?.[0];
    if (match?.id) {
      this.folderIdCache = match.id;
      return match.id;
    }

    const created = await retry(async () =>
      await drive.files.create({
        requestBody: {
          name: this.options.cloudFolderName,
          mimeType: 'application/vnd.google-apps.folder'
        },
        fields: 'id'
      })
    );

    const folderId = created.data.id;
    if (!folderId) {
      throw new Error('Failed to create cloud folder');
    }

    this.folderIdCache = folderId;
    return folderId;
  }

  private async getSaveById(id: string): Promise<CloudSaveRef | null> {
    const saves = await this.listSaves();
    return saves.find((save) => save.id === id) ?? null;
  }

  private async deleteConflictingByName(drive: ReturnType<typeof google.drive>, folderId: string, worldName: string): Promise<void> {
    const escapedName = sanitize(worldName);
    const existing = await retry(async () =>
      await drive.files.list({
        q: `'${folderId}' in parents and name contains '${escapedName}' and mimeType='application/zip' and trashed=false`,
        fields: 'files(id,name)'
      })
    );

    for (const file of existing.data.files ?? []) {
      const fileId = file.id ?? undefined;
      if (!fileId) {
        continue;
      }

      await retry(async () => {
        await drive.files.delete({ fileId });
      });
    }
  }

  private buildOAuthClient(config: OAuthConfig): OAuth2Client {
    return new OAuth2Client(
      config.clientId,
      config.clientSecret ?? undefined,
      `http://${config.redirectHost}:${config.redirectPort}/oauth/callback`
    );
  }

  private async readOAuthConfig(): Promise<OAuthConfig> {
    const raw = await fs.readFile(this.options.oauthConfigPath, 'utf8');
    const data = JSON.parse(raw) as OAuthConfig;

    if (!data.clientId || !data.redirectHost || !data.redirectPort || !Array.isArray(data.scopes)) {
      throw new Error('Invalid OAuth config file');
    }

    return data;
  }

  private async readStoredToken(): Promise<StoredToken | null> {
    try {
      const raw = await fs.readFile(this.options.tokenPath, 'utf8');
      return JSON.parse(raw) as StoredToken;
    } catch {
      return null;
    }
  }

  private async persistToken(token: StoredToken): Promise<void> {
    await fs.mkdir(path.dirname(this.options.tokenPath), { recursive: true });
    await fs.writeFile(this.options.tokenPath, JSON.stringify(token, null, 2), 'utf8');
  }

  private async waitForAuthorizationCode(options: {
    host: string;
    port: number;
    authUrl: string;
    openExternal: (url: string) => Promise<void>;
  }): Promise<string> {
    return await new Promise<string>((resolve, reject) => {
      const server = createServer((req, res) => {
        const requestUrl = req.url ? new URL(req.url, `http://${options.host}:${options.port}`) : null;
        const code = requestUrl?.searchParams.get('code');
        const error = requestUrl?.searchParams.get('error');

        if (error) {
          res.writeHead(400, { 'Content-Type': 'text/plain' });
          res.end(`Authentication failed: ${error}`);
          server.close();
          reject(new Error(`OAuth authorization error: ${error}`));
          return;
        }

        if (!code) {
          res.writeHead(400, { 'Content-Type': 'text/plain' });
          res.end('Missing authorization code');
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('Authentication completed. You can close this tab now.');

        server.close();
        resolve(code);
      });

      server.on('error', reject);

      server.listen(options.port, options.host, async () => {
        try {
          await options.openExternal(options.authUrl);
        } catch (error) {
          server.close();
          reject(error);
        }
      });
    });
  }
}

async function retry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;

  for (const delay of [...DEFAULT_RETRY_DELAYS_MS, 0]) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (delay > 0) {
        await sleep(delay);
      }
    }
  }

  throw lastError;
}

function ensureNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error('Operation cancelled');
  }
}

function sanitize(value: string): string {
  return value.replace(/[^a-zA-Z0-9._ -]/g, '_');
}

async function nextAvailableDirectory(parent: string, base: string): Promise<string> {
  let counter = 1;
  let candidate = path.join(parent, base);

  while (await fileExists(candidate)) {
    candidate = path.join(parent, `${base} (${counter})`);
    counter += 1;
  }

  return candidate;
}

function parseWorldName(fileName: string): string {
  return fileName.replace(/_\d+\.zip$/i, '').replace(/\.zip$/i, '');
}

function toS256Challenge(verifier: string): string {
  const hash = createHash('sha256').update(verifier).digest('base64url');
  return hash;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}
