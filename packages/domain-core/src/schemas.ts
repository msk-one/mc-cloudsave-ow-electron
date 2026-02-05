import { z } from 'zod';

export const launcherKindSchema = z.enum(['vanilla']);

export const installationRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  launcher: launcherKindSchema,
  savesPath: z.string().min(1)
});

export const worldRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.string().min(1),
  installationId: z.string().min(1)
});

export const worldMetadataSchema = worldRefSchema.extend({
  sizeBytes: z.number().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  hasIcon: z.boolean(),
  gameMode: z.enum(['survival', 'creative', 'hardcore', 'unknown']),
  minecraftVersion: z.string().min(1)
});

export const syncConflictPolicySchema = z.enum(['rename-on-conflict', 'overwrite']);

export const cloudSaveRefSchema = z.object({
  id: z.string().min(1),
  worldName: z.string().min(1),
  provider: z.literal('google-drive'),
  sizeBytes: z.number().nonnegative(),
  uploadedAt: z.string().datetime(),
  checksumSha256: z.string().min(1),
  metadata: z.record(z.unknown())
});

export const operationProgressSchema = z.object({
  operationId: z.string().min(1),
  phase: z.string().min(1),
  completed: z.number().nonnegative(),
  total: z.number().nonnegative(),
  message: z.string().optional()
});

export const googleOAuthConfigSchema = z.object({
  clientId: z.string().min(1),
  clientSecret: z.string().optional(),
  redirectHost: z.string().min(1).default('127.0.0.1'),
  redirectPort: z.number().int().positive(),
  scopes: z.array(z.string().min(1)).min(1)
});

export const appConfigSchema = z.object({
  cloudFolderName: z.string().min(1).default('MCS_worlds'),
  defaultConflictPolicy: syncConflictPolicySchema.default('rename-on-conflict'),
  googleOAuth: googleOAuthConfigSchema
});

export const ipcSchemas = {
  world: {
    listInstallations: {
      request: z.object({}),
      response: z.array(installationRefSchema)
    },
    listWorlds: {
      request: z.object({ installationId: z.string().min(1) }),
      response: z.array(worldMetadataSchema)
    },
    inspectWorld: {
      request: z.object({ worldPath: z.string().min(1), installationId: z.string().min(1) }),
      response: worldMetadataSchema
    },
    duplicateWorld: {
      request: z.object({
        sourcePath: z.string().min(1),
        targetName: z.string().min(1),
        conflictPolicy: syncConflictPolicySchema.default('rename-on-conflict')
      }),
      response: worldMetadataSchema
    },
    openLocation: {
      request: z.object({ worldPath: z.string().min(1) }),
      response: z.object({ opened: z.boolean() })
    }
  },
  sync: {
    authenticate: {
      request: z.object({ provider: z.literal('google-drive') }),
      response: z.object({ authenticated: z.boolean() })
    },
    status: {
      request: z.object({ provider: z.literal('google-drive') }),
      response: z.object({ authenticated: z.boolean() })
    },
    listSaves: {
      request: z.object({ provider: z.literal('google-drive') }),
      response: z.array(cloudSaveRefSchema)
    },
    uploadWorld: {
      request: z.object({
        provider: z.literal('google-drive'),
        worldPath: z.string().min(1),
        worldName: z.string().min(1),
        conflictPolicy: syncConflictPolicySchema.default('rename-on-conflict')
      }),
      response: cloudSaveRefSchema
    },
    downloadWorld: {
      request: z.object({
        provider: z.literal('google-drive'),
        cloudSaveId: z.string().min(1),
        targetDirectory: z.string().min(1),
        targetName: z.string().min(1),
        conflictPolicy: syncConflictPolicySchema.default('rename-on-conflict')
      }),
      response: worldMetadataSchema
    },
    deleteSave: {
      request: z.object({ provider: z.literal('google-drive'), cloudSaveId: z.string().min(1) }),
      response: z.object({ deleted: z.boolean() })
    },
    revoke: {
      request: z.object({ provider: z.literal('google-drive') }),
      response: z.object({ revoked: z.boolean() })
    }
  },
  settings: {
    getConfig: {
      request: z.object({}),
      response: appConfigSchema
    },
    updateConfig: {
      request: appConfigSchema,
      response: appConfigSchema
    }
  },
  auth: {
    getSecretStatus: {
      request: z.object({}),
      response: z.object({ hasStoredTokens: z.boolean(), hasOAuthConfig: z.boolean() })
    }
  }
} as const;
