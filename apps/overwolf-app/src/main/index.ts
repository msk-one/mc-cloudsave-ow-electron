import { app as electronApp } from 'electron';

import { StructuredLogger } from '@mc-cloudsave/domain-core';

import { registerIpcHandlers } from './ipc/register-ipc.js';
import { ConfigStore } from './services/config-store.js';
import { OverwolfIntegration } from './services/overwolf-integration.js';
import { WindowManager } from './services/windows.js';

const loggerContext = StructuredLogger.createContext('Main');

const boot = async (): Promise<void> => {
  const showDevTools = process.env.NODE_ENV !== 'production';

  const configStore = new ConfigStore();
  await configStore.initialize();

  const windowManager = new WindowManager();
  const desktopWindow = windowManager.createDesktopWindow(showDevTools);
  windowManager.createOverlayScaffoldWindow(showDevTools);

  registerIpcHandlers({
    configStore,
    windowManager
  });

  const overwolfIntegration = new OverwolfIntegration();
  overwolfIntegration.initialize(desktopWindow);

  StructuredLogger.log('info', loggerContext, 'Application boot completed');
};

electronApp.whenReady().then(() => {
  void boot();
});

electronApp.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    electronApp.quit();
  }
});
