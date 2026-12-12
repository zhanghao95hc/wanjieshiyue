import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { battleReducer, forecast, heroUnit } from '../src/game/battle';
import { campaignReducer as step } from '../src/game/campaign';
import { projectCombat } from '../src/game/combat-projection';
import { HARBOR_CREWS, harborRecruits, specialtyPower, type HarborHero } from '../src/game/harbor-crews';
import { decodeSave, encodeSave } from '../src/game/storage';
import { animationUrl } from '../src/game/animation-assets';
import type { Battle, Unit } from '../src/game/types';

const camp = decodeSave(readFileSync(new URL('../docs/归航灯塔_章节起点.json', import.meta.url), 'utf8'))!;
const team = step(camp, { type: 'FIELD_SWAP', hero: 'ganning', slot: 1 });
const start = step(step(team, { type: 'MARCH' }), { type: 'START_MISSION' });
const unit = (b: Battle, id: string) => b.units.find((u) => u.id === id)!;

// Hold the non-triggering case just outside each threshold.
type Case = (b: Battle, a: Unit, t: Unit, on: boolean) => void;
const distant: Case = (_, a, t, on) => {
  t.x = a.x + (on ? 3 : 2);
};
const checks: Record<HarborHero, Case> = {
  sangyu: (_, a, t, on) => {
    t.hp = on ? 10 : 11;
  },
  lio: (b, a, t, on) => {
    b.units.push({ ...t, id: 'guard', y: t.y + 1, hp: on ? 1 : 0 });
  },
  zhouyu: (_, a, t, on) => {
    t.x = on ? 5 : 4;
    t.y = 5;
  },
  cangjing: (b, a, t, on) => {
    b.units.push({ ...a, id: 'ally', y: a.y + 1, escaped: !on });
  },
  longji: (_, a, t, on) => {
    t.burn = on ? 1 : 0;
  },
  heimdall: (b, a, t, on) => {
    a.x = t.x - 1;
    if (on) b.units.push({ ...a, id: 'ally', x: t.x + 1 });
  },
  cenfeng: (_, a, t, on) => {
    a.moved = !on;
  },
  kira: distant,
  yueying: (_, a, t, on) => {
    t.shield = on ? 1 : 0;
  },
  chiqian: (b, a, t, on) => {
    t.x = a.x + 1;
    if (on) b.units.push({ ...t, id: 'guard', x: a.x - 1 });
  },
  tianhua: (_, a, t, on) => {
    a.hp = on ? 14 : 15;
  },
  freya: (b, a, t, on) => {
    a.x = t.x - 1;
    if (on) b.units.push({ ...a, id: 'ally', x: t.x + 1 });
  },
  suiyu: distant,
  moran: (_, a, t, on) => {
    t.armorBreak = on ? 1 : 0;
  },
  ganning: (_, a, t, on) => {
    a.turnDistance = on ? 3 : 2;
  },
  yinsuo: (b, a, t, on) => {
    b.units.push({ ...t, id: 'guard', x: t.x + 1, escaped: on });
  },
  yunxiao: (_, a, t, on) => {
    t.burn = 1;
    t.root = on ? 1 : 0;
  },
  freyr: (b, a, t, on) => {
    b.units.push({ ...a, id: 'friend', x: a.x - 1, hp: on ? 0 : 1 });
  },
};

describe('十八名新援的个人技', () => {
  it.each(HARBOR_CREWS.flat())('%s 满足条件时只增强个人技', (id) => {
    const recipe = harborRecruits[id];
    for (const on of [false, true]) {
      const b = structuredClone(start.battle!);
      const a = heroUnit(id, 1, 5, camp);
      const t = recipe.heal ? heroUnit('lan', 3, 5, camp) : unit(b, 'dockhand');
      Object.assign(a, { hp: 20, maxHp: 20 });
      Object.assign(t, { x: 3, y: 5, hp: 19, maxHp: 20, shield: 0 });
      b.units = [a, t];
      checks[id](b, a, t, on);
      expect(specialtyPower(b, a, t, 'skill')).toBe(on ? (recipe.heal ? 4 : 3) : 0);
      expect(specialtyPower(b, a, t, 'art')).toBe(0);
      expect(specialtyPower(b, a, t, 'attack')).toBe(0);
      expect(forecast(b, a, t, 'skill').effect).toContain(on ? '已触发' : '未触发');
    }
  });

  it('甘宁冲刺在撤销、他人待命、读档、出招、回溯和回合切换后与预测一致', () => {
    const b = structuredClone(start.battle!);
    Object.assign(unit(b, 'ganning'), { x: 1, y: 4, accuracy: 180, crit: 0 });
    Object.assign(unit(b, 'dockhand'), { x: 5, y: 4, hp: 60, maxHp: 60, def: 8, luck: 30, shield: 0 });
    const move = battleReducer(b, { type: 'MOVE', id: 'ganning', x: 4, y: 4 });
    expect(unit(move, 'ganning').turnDistance).toBe(3);
    const cancel = battleReducer(move, { type: 'CANCEL_MOVE', id: 'ganning' });
    expect(unit(cancel, 'ganning').turnDistance).toBeUndefined();
    const committed = battleReducer(move, { type: 'WAIT', id: 'lan' });
    expect(unit(committed, 'ganning').start).toBeNull();
    const saved = decodeSave(encodeSave({ ...start, battle: committed }))!.battle!;
    const actor = unit(saved, 'ganning'),
      target = unit(saved, 'dockhand');
    const preview = projectCombat(saved, actor, target, 'skill');
    expect(preview.f.damage).toBe(forecast(saved, { ...actor, turnDistance: 2 }, target, 'skill').damage + 3);
    const hit = battleReducer(saved, { type: 'COMBAT', id: 'ganning', target: 'dockhand', mode: 'skill' });
    expect(unit(hit, 'dockhand').hp).toBe(preview.targetHp);
    const back = battleReducer(hit, { type: 'REWIND', index: hit.past.length - 1 });
    expect(unit(back, 'ganning').turnDistance).toBe(3);
    const reset = battleReducer(back, { type: 'REWIND', index: 0 });
    expect(unit(reset, 'ganning').turnDistance).toBeUndefined();
    let next = battleReducer(hit, { type: 'END_TURN' });
    for (let i = 0; i < 40 && next.phase === 'enemy'; i++) next = battleReducer(next, { type: 'ENEMY_STEP' });
    expect(next.turn).toBe(2);
    expect(unit(next, 'ganning').turnDistance).toBeUndefined();
    unit(move, 'ganning').turnDistance = 4;
    expect(decodeSave(encodeSave({ ...start, battle: move }))).toBeNull();
  });

  it('新援均有独立源图、动作、全身像、肖像和头像', () => {
    const hashes = new Set<string>();
    for (const id of HARBOR_CREWS.flat()) {
      expect(animationUrl(id)).toBe('/assets/actors-v12/' + id + '.webp');
      const paths = [
        'art/actors-v12/' + id + '.png',
        'public' + animationUrl(id),
        ...['heroes', 'faces', 'portraits'].map(
          (dir) => 'public/assets/characters/' + dir + '/' + id + '.webp',
        ),
      ];
      for (const path of paths) {
        const image = readFileSync(new URL('../' + path, import.meta.url));
        expect(image.length).toBeGreaterThan(1000);
        hashes.add(createHash('sha256').update(image).digest('hex'));
      }
    }
    expect(hashes.size).toBe(18 * 5);
  });
});
