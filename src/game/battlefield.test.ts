import { describe, expect, it } from 'vitest';
import { backdropProjection, BATTLEFIELDS, cellBounds, pointFromArtwork, tokenStyle } from './battlefield';
import { terrainAt } from './data';
import { newCampaign } from './campaign';
import { createBattle } from './battle';
import { decodeSave, encodeSave } from './storage';

describe('battlefield coordinates follow the intact painting', () => {
  it('uses equally sized squares and maps every centre back to its cell on both maps', () => {
    for (const mission of ['training', 'bridge'] as const) {
      const map = BATTLEFIELDS[mission];
      expect(map.columns).toHaveLength(15); expect(map.rows).toHaveLength(11);
      for (let y = 0; y < 10; y++) for (let x = 0; x < 14; x++) {
        const rect = cellBounds(mission, { x, y });
        expect(rect.width).toBeGreaterThan(0); expect(rect.height).toBeGreaterThan(0);
        expect(rect.width).toBe(106); expect(rect.height).toBe(rect.width);
        expect(pointFromArtwork(mission, rect.x + rect.width / 2, rect.y + rect.height / 2)).toEqual({ x, y });
      }
    }
  });
  it('keeps the courtyard fence and outside margins outside the battle plane', () => {
    expect(pointFromArtwork('training', 740, BATTLEFIELDS.training.rows.at(-1)! + 10)).toBeNull();
    expect(pointFromArtwork('training', 0, 500)).toBeNull();
    expect(cellBounds('training', { x: 0, y: 0 })).toMatchObject({ x: 12, y: 55 });
    expect(BATTLEFIELDS.training.height - BATTLEFIELDS.training.rows.at(-1)!).toBe(113);
  });
  it('projects the complete painted stone deck onto both square bridge lanes', () => {
    const projection = backdropProjection('bridge');
    const left = projection.columns.find(edge => edge.source === 606)!.destination;
    const right = projection.columns.find(edge => edge.source === 878)!.destination;
    const top = projection.rows.find(edge => edge.source === 448)!.destination;
    const bottom = projection.rows.find(edge => edge.source === 584)!.destination;
    for (const y of [4, 5]) for (const x of [6, 7]) {
      const r = cellBounds('bridge', { x, y });
      expect(r.x).toBeGreaterThanOrEqual(left); expect(r.x + r.width).toBeLessThanOrEqual(right);
      expect(r.y).toBeGreaterThanOrEqual(top); expect(r.y + r.height).toBeLessThanOrEqual(bottom);
      expect(terrainAt('bridge', x, y)).toBe('bridge');
    }
  });
  it('preserves the entire painting exactly once with continuous joins and no cropped borders', () => {
    for (const mission of ['training', 'bridge'] as const) {
      const map = BATTLEFIELDS[mission], projection = backdropProjection(mission);
      for (const [edges, sourceSize, size] of [[projection.columns, 1484, map.width], [projection.rows, 1060, map.height]] as const) {
        expect(edges[0]).toEqual({ source: 0, destination: 0 });
        expect(edges.at(-1)).toEqual({ source: sourceSize, destination: size });
        let coverage = 0;
        for (let i = 1; i < edges.length; i++) {
          expect(edges[i].source).toBeGreaterThan(edges[i - 1].source);
          expect(edges[i].destination).toBeGreaterThan(edges[i - 1].destination);
          coverage += edges[i].source - edges[i - 1].source;
        }
        expect(coverage).toBe(sourceSize);
      }
    }
  });
  it('keeps practice equipment, planting beds and tents impassable', () => {
    for (const p of [{ x: 4, y: 0 }, { x: 1, y: 1 }, { x: 12, y: 8 }, { x: 1, y: 9 }]) expect(terrainAt('training', p.x, p.y)).toBe('wall');
    expect(terrainAt('bridge', 12, 8)).toBe('wall'); expect(terrainAt('bridge', 13, 9)).toBe('wall');
    expect(terrainAt('training', 3, 3)).toBe('stone');
  });
  it('maintains identical token dimensions over narrow and wide paving cells', () => {
    for (const mission of ['training', 'bridge'] as const) {
      const a = tokenStyle(mission, { x: 2, y: 2 }), b = tokenStyle(mission, { x: 6, y: 4 });
      expect(a.width).toBe(b.width); expect(a.height).toBe(b.height);
      const map = BATTLEFIELDS[mission], rect = cellBounds(mission, { x: 6, y: 4 });
      expect(parseFloat(b.left) / 100 * map.width + map.tokenSize / 2).toBeCloseTo(rect.x + rect.width / 2);
      expect(parseFloat(b.top) / 100 * map.height + map.tokenSize * .78).toBeCloseTo(rect.y + rect.height / 2);
    }
  });
  it('repairs older saves on scenery without losing health, resources or rewind history', () => {
    const c = newCampaign(); c.stage = 'battle'; c.battle = createBattle(c, 'bridge');
    const u = c.battle.units.find(u => u.id === 'zhao')!; u.x = 12; u.y = 8; u.hp = 17;
    const before = structuredClone(c.battle); const { past, rewinds, ...core } = before; void past; void rewinds;
    c.battle.past.push({ label: '旧版本移动', core });
    const restored = decodeSave(encodeSave(c))!;
    const z = restored.battle!.units.find(u => u.id === 'zhao')!;
    expect(terrainAt('bridge', z.x, z.y)).not.toBe('wall'); expect(z.hp).toBe(17);
    expect(restored.gold).toBe(c.gold); expect(restored.battle!.rewinds).toBe(3); expect(restored.battle!.past).toHaveLength(1);
    const oldZ = restored.battle!.past[0].core.units.find(u => u.id === 'zhao')!;
    expect(terrainAt('bridge', oldZ.x, oldZ.y)).not.toBe('wall');
  });
});
