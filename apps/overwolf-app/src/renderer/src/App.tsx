import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { useUiStore } from './store';

export function App() {
  const queryClient = useQueryClient();
  const { selectedInstallationId, setSelectedInstallationId, logs, appendLog } = useUiStore();

  const [duplicateTarget, setDuplicateTarget] = useState('');
  const [selectedWorldPath, setSelectedWorldPath] = useState('');

  useEffect(() => {
    const unsubscribe = window.mcCloudSave.system.onLog((message) => {
      appendLog(message);
    });

    return unsubscribe;
  }, [appendLog]);

  const installationsQuery = useQuery({
    queryKey: ['installations'],
    queryFn: window.mcCloudSave.world.listInstallations
  });

  useEffect(() => {
    if (!selectedInstallationId && installationsQuery.data?.length) {
      const firstInstallation = installationsQuery.data[0];
      if (firstInstallation) {
        setSelectedInstallationId(firstInstallation.id);
      }
    }
  }, [installationsQuery.data, selectedInstallationId, setSelectedInstallationId]);

  const worldsQuery = useQuery({
    queryKey: ['worlds', selectedInstallationId],
    queryFn: async () => await window.mcCloudSave.world.listWorlds(selectedInstallationId ?? ''),
    enabled: Boolean(selectedInstallationId)
  });

  const syncStatusQuery = useQuery({
    queryKey: ['sync-status'],
    queryFn: window.mcCloudSave.sync.status
  });

  const cloudSavesQuery = useQuery({
    queryKey: ['cloud-saves'],
    queryFn: window.mcCloudSave.sync.listSaves
  });

  const duplicateMutation = useMutation({
    mutationFn: async () => {
      if (!selectedWorldPath || !duplicateTarget) {
        return null;
      }

      return await window.mcCloudSave.world.duplicateWorld(selectedWorldPath, duplicateTarget);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['worlds', selectedInstallationId] });
      setDuplicateTarget('');
    }
  });

  const connectMutation = useMutation({
    mutationFn: window.mcCloudSave.sync.authenticate,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sync-status'] });
      await queryClient.invalidateQueries({ queryKey: ['cloud-saves'] });
    }
  });

  const selectedWorld = useMemo(() => {
    return worldsQuery.data?.find((world) => world.path === selectedWorldPath) ?? null;
  }, [worldsQuery.data, selectedWorldPath]);

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <h1>MC Cloud Save</h1>
          <p>Overwolf Electron rewrite baseline</p>
        </div>
        <button onClick={async () => await window.mcCloudSave.overlay.toggle()}>Toggle Overlay Scaffold</button>
      </header>

      <section className="grid">
        <article className="panel">
          <h2>Installations</h2>
          <select
            value={selectedInstallationId ?? ''}
            onChange={(event) => {
              setSelectedInstallationId(event.target.value);
              setSelectedWorldPath('');
            }}
          >
            <option value="">Select installation</option>
            {installationsQuery.data?.map((installation) => (
              <option key={installation.id} value={installation.id}>
                {installation.name} ({installation.launcher})
              </option>
            ))}
          </select>
          <h3>Worlds</h3>
          <ul className="list">
            {worldsQuery.data?.map((world) => (
              <li key={world.id}>
                <button
                  className={selectedWorldPath === world.path ? 'active' : ''}
                  onClick={() => {
                    setSelectedWorldPath(world.path);
                    setDuplicateTarget(`${world.name} - Copy`);
                  }}
                >
                  {world.name} ({formatBytes(world.sizeBytes)})
                </button>
              </li>
            ))}
          </ul>
        </article>

        <article className="panel">
          <h2>World Actions</h2>
          {selectedWorld ? (
            <>
              <dl>
                <dt>Name</dt>
                <dd>{selectedWorld.name}</dd>
                <dt>Path</dt>
                <dd>{selectedWorld.path}</dd>
                <dt>Updated</dt>
                <dd>{selectedWorld.updatedAt}</dd>
              </dl>
              <div className="row">
                <input
                  value={duplicateTarget}
                  onChange={(event) => setDuplicateTarget(event.target.value)}
                  placeholder="Duplicate name"
                />
                <button disabled={duplicateMutation.isPending} onClick={() => duplicateMutation.mutate()}>
                  Duplicate
                </button>
              </div>
              <div className="row">
                <button onClick={async () => await window.mcCloudSave.world.openLocation(selectedWorld.path)}>
                  Open Location
                </button>
                <button onClick={async () => {
                  await window.mcCloudSave.sync.uploadWorld(selectedWorld.path, selectedWorld.name);
                  await queryClient.invalidateQueries({ queryKey: ['cloud-saves'] });
                }}>
                  Upload to Cloud
                </button>
              </div>
            </>
          ) : (
            <p>Select a world to view actions.</p>
          )}
        </article>

        <article className="panel">
          <h2>Cloud Sync</h2>
          <p>Status: {syncStatusQuery.data?.authenticated ? 'Authenticated' : 'Not authenticated'}</p>
          <button disabled={connectMutation.isPending} onClick={() => connectMutation.mutate()}>
            Authenticate Google Drive
          </button>
          <h3>Cloud Saves</h3>
          <ul className="list">
            {cloudSavesQuery.data?.map((save) => (
              <li key={save.id}>
                <span>{save.worldName}</span>
                <button
                  onClick={async () => {
                    if (!selectedInstallationId || !installationsQuery.data) {
                      return;
                    }
                    const installation = installationsQuery.data.find((item) => item.id === selectedInstallationId);
                    if (!installation) {
                      return;
                    }
                    await window.mcCloudSave.sync.downloadWorld(save.id, installation.savesPath, save.worldName);
                    await queryClient.invalidateQueries({ queryKey: ['worlds', selectedInstallationId] });
                  }}
                >
                  Download
                </button>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="panel logs">
        <h2>System Logs</h2>
        <pre>{logs.join('\n')}</pre>
      </section>
    </main>
  );
}

function formatBytes(sizeBytes: number): string {
  if (sizeBytes < 1024) {
    return `${sizeBytes} B`;
  }

  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} KB`;
  }

  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}
