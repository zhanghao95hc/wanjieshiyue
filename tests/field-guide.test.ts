import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createBattle } from '../src/game/battle';
import { newCampaign } from '../src/game/campaign';
import { fieldGuide, illustrations } from '../src/game/field-guide';
import { deploymentNodes, fieldNodes, rescueDeadline } from '../src/game/expedition';
import { decodeSave } from '../src/game/storage';
import type { Battle, ExpeditionMission } from '../src/game/types';

function expedition(mission: ExpeditionMission) {
  const camp = decodeSave(readFileSync(new URL('../docs/归航灯塔_章节起点.json', import.meta.url), 'utf8'))!;
  camp.expedition!.mission = mission;
  return createBattle(camp, mission);
}
const entry = (b: Battle, id: string) => fieldGuide(b).find(n => n.id === id);

describe('战场要点', () => {
  it('出战前的部署图与两种难度下的机关坐标一致', () => {
    for (const mission of ['foundry', 'kiln', 'beacon'] as const) {
      const b = expedition(mission);
      for (const staged of [true, false]) {
        const plan = deploymentNodes({ mission, priority: b.field!.priority, party: [], corps: b.field!.corps }, staged);
        if (mission === 'foundry' && staged) b.field!.carrier = 'lan';
        else delete b.field!.carrier;
        if (!staged) b.units = b.units.filter(u => u.id !== 'heater');
        expect(plan).toHaveLength(fieldNodes(b).length);
        expect(plan).toEqual(expect.arrayContaining(fieldNodes(b)));
      }
    }
  });

  it('平面和空间视角按同一图集区分九种机关', () => {
    const foundry = expedition('foundry');
    foundry.field!.carrier = 'lan';
    const missions = [expedition('beacon'), foundry, expedition('kiln'), createBattle(newCampaign(), 'bridge')];
    const used = missions.flatMap(b => fieldGuide(b).flatMap(n => n.piece ?? []));
    expect(new Set(used)).toEqual(new Set(illustrations));
    expect(illustrations.length).toBe(9);
  });

  it('双灯先后奖励、救援时限与绞盘值守按当前战况切换', () => {
    const b = expedition('beacon');
    expect(entry(b, 'north')!.detail).toContain('护盾');
    expect(entry(b, 'south')!.detail).toContain('回复');
    b.turn = rescueDeadline;
    b.field!.opened.push('south');
    expect(entry(b, 'north')!.detail).toBe('未点亮');
    expect(entry(b, 'rescue')!.urgent).toBe(true);
    b.turn++;
    expect(entry(b, 'rescue')!.retired).toBe(true);
    b.field!.opened.push('north');
    expect(entry(b, 'rescue')!.urgent).toBe(true);
    Object.assign(b.units.find(u => u.id === 'lan')!, { x: 9, y: 4 });
    expect(entry(b, 'rescue')!.done).toBe(true);
    b.field!.held = 1;
    expect(entry(b, 'signal')!.detail).toBe('可发信号');
  });

  it('占用的闸台让出人像位置，交表台在取得水压表后显示', () => {
    const b = expedition('foundry');
    expect(entry(b, 'north')).toMatchObject({ occupied: true, detail: '先击退守卫' });
    expect(entry(b, 'gauge')).toBeUndefined();
    b.units.find(u => u.id === 'keeper-north')!.hp = 0;
    expect(entry(b, 'north')).toMatchObject({ occupied: false, detail: '可复位' });
    b.field!.carrier = 'lan';
    expect(entry(b, 'gauge')).toMatchObject({ x: 1, y: 4, done: false });
  });

  it('护送标记跟随炉车，兼容没有炉车的早期存档', () => {
    const b = expedition('kiln');
    const cart = b.units.find(u => u.id === 'heater')!;
    cart.x = 4;
    expect(entry(b, 'heater')!.x).toBe(4);
    b.units = b.units.filter(u => u.id !== 'heater');
    delete b.field!.staged;
    expect(entry(b, 'heater')).toBeUndefined();
    expect(fieldGuide(b).some(n => n.piece === 'valve')).toBe(true);
  });

  it('取走药箱后清除地图图标，撤离车辆不再接受定位', () => {
    const b = createBattle(newCampaign(), 'bridge');
    expect(entry(b, 'cache')!.caption).toBe('药箱');
    b.cache = true;
    b.units.find(u => u.id === 'wagon1')!.escaped = true;
    expect(entry(b, 'cache')).toMatchObject({ done: true, retired: true, caption: undefined });
    expect(entry(b, 'wagon1')).toMatchObject({ done: true, retired: true });
  });

  it('演习与两条行动令使用各自的战斗目标', () => {
    const campaign = newCampaign();
    const ids = (b: Battle) => fieldGuide(b).map(n => n.id);
    expect(ids(createBattle(campaign, 'training'))).toEqual(['e1', 'e2', 'e3']);
    expect(ids(createBattle(campaign, 'testimony'))).toEqual(['witness', 'lan']);
    expect(ids(createBattle(campaign, 'warrant'))).toEqual(['courier', 'escort']);
  });
});
