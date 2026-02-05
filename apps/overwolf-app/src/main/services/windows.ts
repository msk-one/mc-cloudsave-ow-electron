import path from 'node:path';

import { BrowserWindow } from 'electron';

export class WindowManager {
  private desktopWindow: BrowserWindow | null = null;
  private overlayScaffoldWindow: BrowserWindow | null = null;

  public createDesktopWindow(showDevTools: boolean): BrowserWindow {
    this.desktopWindow = new BrowserWindow({
      width: 1180,
      height: 820,
      minWidth: 900,
      minHeight: 620,
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, '../../preload/index.js'),
        devTools: showDevTools
      }
    });

    this.desktopWindow.on('ready-to-show', () => this.desktopWindow?.show());

    if (process.env.VITE_DEV_SERVER_URL) {
      void this.desktopWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    } else {
      void this.desktopWindow.loadFile(path.join(__dirname, '../../renderer/index.html'));
    }

    return this.desktopWindow;
  }

  public createOverlayScaffoldWindow(showDevTools: boolean): BrowserWindow {
    this.overlayScaffoldWindow = new BrowserWindow({
      width: 420,
      height: 220,
      show: false,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, '../../preload/index.js'),
        devTools: showDevTools
      }
    });

    if (process.env.VITE_DEV_SERVER_URL) {
      void this.overlayScaffoldWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}?overlay=1`);
    } else {
      void this.overlayScaffoldWindow.loadFile(path.join(__dirname, '../../renderer/index.html'), { query: { overlay: '1' } });
    }

    return this.overlayScaffoldWindow;
  }

  public toggleOverlayWindow(): boolean {
    if (!this.overlayScaffoldWindow) {
      return false;
    }

    if (this.overlayScaffoldWindow.isVisible()) {
      this.overlayScaffoldWindow.hide();
      return false;
    }

    this.overlayScaffoldWindow.showInactive();
    return true;
  }

  public getDesktopWindow(): BrowserWindow | null {
    return this.desktopWindow;
  }
}
