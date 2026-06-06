const API_BASE = process.env.API_BASE ?? 'http://localhost:3001';

export async function createSmokeLevel(): Promise<string> {
  const res = await fetch(`${API_BASE}/api/levels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: `E2E Smoke ${Date.now()}` }),
  });
  if (!res.ok) throw new Error(`Level create failed: ${res.status}`);
  const level = await res.json();
  const layerId: string = level.spawnLayerId;

  await fetch(`${API_BASE}/api/levels/${level.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ spawnX: -200, spawnY: 0 }),
  });

  await fetch(`${API_BASE}/api/levels/${level.id}/collisions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'WALL',
      layerId,
      vertices: [[-300, 100], [400, 100], [400, 160], [-300, 160]],
    }),
  });

  await fetch(`${API_BASE}/api/levels/${level.id}/collisions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'EXIT',
      layerId,
      vertices: [[200, 50], [320, 50], [320, 100], [200, 100]],
    }),
  });

  return level.id;
}

export async function deleteLevel(id: string): Promise<void> {
  await fetch(`${API_BASE}/api/levels/${id}`, { method: 'DELETE' });
}
