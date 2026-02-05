import { create } from 'zustand';

interface UiState {
  selectedInstallationId: string | null;
  logs: string[];
  setSelectedInstallationId: (id: string | null) => void;
  appendLog: (message: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  selectedInstallationId: null,
  logs: [],
  setSelectedInstallationId: (id) => set({ selectedInstallationId: id }),
  appendLog: (message) =>
    set((state) => ({
      logs: [...state.logs, `${new Date().toISOString()} ${message}`].slice(-200)
    }))
}));
