import path from 'node:path';

export function resolveWithin(baseDir: string, unsafeRelativeOrAbsolutePath: string): string {
  const candidate = path.resolve(baseDir, unsafeRelativeOrAbsolutePath);
  const normalizedBase = path.resolve(baseDir);

  if (candidate !== normalizedBase && !candidate.startsWith(`${normalizedBase}${path.sep}`)) {
    throw new Error(`Path traversal detected: ${unsafeRelativeOrAbsolutePath}`);
  }

  return candidate;
}
