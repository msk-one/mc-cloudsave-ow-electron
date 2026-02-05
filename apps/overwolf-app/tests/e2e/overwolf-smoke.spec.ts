import { test } from '@playwright/test';

test('overwolf runtime smoke placeholder', async () => {
  test.skip(true, 'Requires Overwolf runtime on Windows host for real e2e execution');
});
