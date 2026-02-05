import { app as electronApp } from 'electron';

import { StructuredLogger } from '@mc-cloudsave/domain-core';

import type { BrowserWindow } from 'electron';
import type { overwolf } from '@overwolf/ow-electron';

const loggerContext = StructuredLogger.createContext('OverwolfIntegration');

export class OverwolfIntegration {
  private readonly owApp = electronApp as unknown as overwolf.OverwolfApp;

  public initialize(mainWindow: BrowserWindow): void {
    const packageManager = this.owApp.overwolf?.packages as any;

    if (!packageManager) {
      StructuredLogger.log('warn', loggerContext, 'Overwolf package manager unavailable (non-OW runtime)');
      return;
    }

    packageManager.on('ready', async (_event: unknown, packageName: string, version: string) => {
      StructuredLogger.log('info', loggerContext, 'Overwolf package ready', { packageName, version });

      if (packageName === 'overlay') {
        await this.registerOverlayGames();
      }

      if (packageName === 'gep') {
        await this.registerGepGames();
      }

      mainWindow.webContents.send('system.log', `[ow] package ready: ${packageName}@${version}`);
    });

    packageManager.on('failed-to-initialize', (_event: unknown, packageName: string, ...details: unknown[]) => {
      StructuredLogger.log('error', loggerContext, 'Overwolf package failed-to-initialize', {
        packageName,
        details
      });
    });

    packageManager.on('crashed', (_event: unknown, packageName: string, ...details: unknown[]) => {
      StructuredLogger.log('error', loggerContext, 'Overwolf package crashed', {
        packageName,
        details
      });
    });
  }

  private async registerOverlayGames(): Promise<void> {
    const overlayApi = (this.owApp.overwolf?.packages as any)?.overlay;

    if (!overlayApi) {
      return;
    }

    overlayApi.removeAllListeners();
    overlayApi.on('game-launched', (event: any, gameInfo: any) => {
      StructuredLogger.log('info', loggerContext, 'Overlay game launch event', {
        gameId: gameInfo.gameId,
        name: gameInfo.name,
        elevated: gameInfo.processInfo?.isElevated
      });

      if (gameInfo.processInfo?.isElevated) {
        return;
      }

      event.inject();
    });

    overlayApi.on('game-focus-changed', (_event: any, _window: any, game: any, focus: any) => {
      StructuredLogger.log('debug', loggerContext, 'Overlay game focus changed', {
        gameId: game?.gameId,
        focus
      });
    });

    await overlayApi.registerGames({ gamesIds: [10878, 7764, 5426] });
  }

  private async registerGepGames(): Promise<void> {
    const gepApi = (this.owApp.overwolf?.packages as any)?.gep;

    if (!gepApi) {
      return;
    }

    gepApi.removeAllListeners();

    gepApi.on('game-detected', (event: any, gameId: number, gameName: string) => {
      StructuredLogger.log('info', loggerContext, 'GEP game detected', { gameId, gameName });
      event.enable();
    });

    gepApi.on('new-game-event', (_event: any, gameId: number, payload: unknown) => {
      StructuredLogger.log('debug', loggerContext, 'GEP event', { gameId, payload });
    });

    await gepApi.setRequiredFeatures(10878, []);
  }
}
