import { describe, expect, it } from 'vitest';

import { resolveWithin } from './path-security.js';

describe('resolveWithin', () => {
  it('resolves safe nested paths', () => {
    const result = resolveWithin('C:/games/worlds', 'my-world/level.dat');
    expect(result.replace(/\\/g, '/')).toContain('C:/games/worlds/my-world/level.dat');
  });

  it('rejects traversal paths', () => {
    expect(() => resolveWithin('C:/games/worlds', '../secrets/token.json')).toThrow('Path traversal detected');
  });
});
