import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { levelRoutes } from '../../src/routes/levels.js';
import { layerRoutes } from '../../src/routes/layers.js';

const prisma = new PrismaClient();

describe('Layer routes', () => {
  const app = Fastify();
  app.decorate('prisma', prisma);
  app.register(levelRoutes);
  app.register(layerRoutes);

  let levelId: string;
  let mainLayerId: string;

  beforeAll(async () => {
    await app.ready();
    const res = await app.inject({
      method: 'POST', url: '/api/levels',
      payload: { name: 'Layer Test Level' },
    });
    const level = res.json();
    levelId = level.id;
    mainLayerId = level.spawnLayerId;
  });

  afterAll(async () => {
    await prisma.level.deleteMany({ where: { id: levelId } });
    await prisma.$disconnect();
    await app.close();
  });

  it('POST /api/levels creates a default Main layer and spawnLayerId', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/levels', payload: { name: 'Defaults' },
    });
    expect(res.statusCode).toBe(201);
    const level = res.json();
    expect(level.layers).toHaveLength(1);
    expect(level.layers[0].name).toBe('Main');
    expect(level.layers[0].order).toBe(0);
    expect(level.spawnLayerId).toBe(level.layers[0].id);
    await prisma.level.delete({ where: { id: level.id } });
  });

  it('POST /api/levels/:levelId/layers creates a layer on top', async () => {
    const res = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers`,
      payload: { name: 'Foreground' },
    });
    expect(res.statusCode).toBe(201);
    const layer = res.json();
    expect(layer.name).toBe('Foreground');
    expect(layer.order).toBe(1);
    expect(layer.opacity).toBe(1);
    expect(layer.parallax).toBe(1);
  });

  it('PATCH /api/layers/:id updates name, opacity, parallax', async () => {
    const created = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers`, payload: { name: 'Sky' },
    });
    const id = created.json().id;
    const res = await app.inject({
      method: 'PATCH', url: `/api/layers/${id}`,
      payload: { name: 'Distant Sky', opacity: 0.5, parallax: 0.3 },
    });
    expect(res.statusCode).toBe(200);
    const layer = res.json();
    expect(layer.name).toBe('Distant Sky');
    expect(layer.opacity).toBe(0.5);
    expect(layer.parallax).toBe(0.3);
  });

  it('POST /api/levels/:levelId/layers/reorder reassigns order by list index', async () => {
    const layers = (await app.inject({ method: 'GET', url: `/api/levels/${levelId}` }))
      .json().layers as Array<{ id: string }>;
    const reversed = [...layers].reverse().map((l) => l.id);
    const res = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers/reorder`,
      payload: { layerIds: reversed },
    });
    expect(res.statusCode).toBe(200);
    const updated = res.json() as Array<{ id: string; order: number }>;
    expect(updated.map((l) => l.id)).toEqual(reversed);
    expect(updated.map((l) => l.order)).toEqual(updated.map((_, i) => i));
  });

  it('rejects reorder with duplicate ids', async () => {
    const layers = (await app.inject({ method: 'GET', url: `/api/levels/${levelId}` }))
      .json().layers as Array<{ id: string }>;
    const withDuplicate = [layers[0].id, ...layers.slice(2).map((l) => l.id), layers[0].id];
    const res = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers/reorder`,
      payload: { layerIds: withDuplicate },
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects reorder when the id list does not match', async () => {
    const res = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers/reorder`,
      payload: { layerIds: ['nonexistent'] },
    });
    expect(res.statusCode).toBe(400);
  });

  it('DELETE /api/layers/:id refuses the spawn layer', async () => {
    const res = await app.inject({ method: 'DELETE', url: `/api/layers/${mainLayerId}` });
    expect(res.statusCode).toBe(409);
  });

  it('DELETE /api/layers/:id deletes a non-spawn layer with its content', async () => {
    const created = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers`, payload: { name: 'Doomed' },
    });
    const id = created.json().id;
    const res = await app.inject({ method: 'DELETE', url: `/api/layers/${id}` });
    expect(res.statusCode).toBe(204);
    expect(await prisma.layer.findUnique({ where: { id } })).toBeNull();
  });

  it('DELETE /api/layers/:id refuses the last layer', async () => {
    const lone = await app.inject({ method: 'POST', url: '/api/levels', payload: { name: 'Lone' } });
    const level = lone.json();
    const res = await app.inject({ method: 'DELETE', url: `/api/layers/${level.layers[0].id}` });
    expect(res.statusCode).toBe(409);
    await prisma.level.delete({ where: { id: level.id } });
  });

  it('PATCH /api/levels/:id with spawnLayerId resets that layer parallax to 1', async () => {
    const created = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers`, payload: { name: 'New Spawn Home' },
    });
    const newLayerId = created.json().id;
    // Non-spawn layer: parallax change is allowed
    const setParallax = await app.inject({
      method: 'PATCH', url: `/api/layers/${newLayerId}`, payload: { parallax: 0.5 },
    });
    expect(setParallax.statusCode).toBe(200);

    const res = await app.inject({
      method: 'PATCH', url: `/api/levels/${levelId}`,
      payload: { spawnLayerId: newLayerId },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().spawnLayerId).toBe(newLayerId);

    const layer = await prisma.layer.findUnique({ where: { id: newLayerId } });
    expect(layer?.parallax).toBe(1);

    // Restore the original spawn layer so later tests keep their assumptions
    await app.inject({
      method: 'PATCH', url: `/api/levels/${levelId}`,
      payload: { spawnLayerId: mainLayerId },
    });
  });

  it('PATCH /api/layers/:id refuses parallax changes on the spawn layer', async () => {
    const res = await app.inject({
      method: 'PATCH', url: `/api/layers/${mainLayerId}`, payload: { parallax: 0.5 },
    });
    expect(res.statusCode).toBe(409);

    const layer = await prisma.layer.findUnique({ where: { id: mainLayerId } });
    expect(layer?.parallax).toBe(1);
  });

  it('PATCH /api/layers/:id allows parallax: 1 and other props on the spawn layer', async () => {
    const res = await app.inject({
      method: 'PATCH', url: `/api/layers/${mainLayerId}`,
      payload: { parallax: 1, opacity: 0.8 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().opacity).toBe(0.8);
  });

  it('GET /api/layers/:id/stats counts tiles and collisions of that layer only', async () => {
    const created = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers`, payload: { name: 'Stats' },
    });
    const statsLayerId = created.json().id;

    await prisma.tile.createMany({
      data: [
        { levelId, layerId: statsLayerId, x: 0, y: 0, width: 64, height: 64, imageKey: 'stats-a', prompt: '', zIndex: 0 },
        { levelId, layerId: statsLayerId, x: 64, y: 0, width: 64, height: 64, imageKey: 'stats-b', prompt: '', zIndex: 1 },
        { levelId, layerId: mainLayerId, x: 0, y: 64, width: 64, height: 64, imageKey: 'stats-other', prompt: '', zIndex: 2 },
      ],
    });
    await prisma.collisionShape.create({
      data: { levelId, layerId: statsLayerId, type: 'WALL', vertices: [[0, 0], [64, 0], [64, 64]] },
    });

    const res = await app.inject({ method: 'GET', url: `/api/layers/${statsLayerId}/stats` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ tiles: 2, collisions: 1 });
  });

  it('GET /api/layers/:id/stats returns 404 for an unknown layer', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/layers/nonexistent/stats' });
    expect(res.statusCode).toBe(404);
  });
});
