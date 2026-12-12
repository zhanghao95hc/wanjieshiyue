import { describe, expect, it } from 'vitest';
import { battleReducer, createBattle } from './battle';
import { newCampaign } from './campaign';
import { buildPlayback, movingPoint } from './playback';
import { tokenStyle } from './battlefield';
import type { Battle, BattleAction } from './types';

const training = () => createBattle(newCampaign(), 'training');
const unit = (b: Battle, id: string) => b.units.find(u => u.id === id)!;
function combat() {
  const b = training(), actor = unit(b, 'zhao'), enemy = unit(b, 'e1');
  enemy.x = 4; enemy.y = 3; enemy.hp = enemy.maxHp = 100; actor.accuracy = enemy.accuracy = 300;
  actor.crit = enemy.crit = 0; actor.speed = 30; enemy.speed = 7;
  return b;
}
const attack: BattleAction = { type: 'COMBAT', id: 'zhao', target: 'e1', mode: 'attack' };

describe('battle presentation uses real resolved events', () => {
  it('shows attack, counterattack and follow-up separately with incremental HP', () => {
    const b = combat(), next = battleReducer(b, attack), steps = buildPlayback(b, next, attack);
    expect(steps.map(s => s.actor)).toEqual(['zhao', 'e1', 'zhao']);
    expect(steps[1].label).toContain('反击'); expect(steps[2].label).toContain('追击');
    expect(unit(steps[0].before, 'e1').hp).toBe(100);
    expect(unit(steps[0].after, 'e1').hp).toBeGreaterThan(unit(next, 'e1').hp);
    expect(unit(steps[2].after, 'e1').hp).toBe(unit(next, 'e1').hp);
    expect(unit(steps[1].before, 'zhao').hp).toBe(unit(b, 'zhao').hp);
    expect(unit(steps[1].after, 'zhao').hp).toBe(unit(next, 'zhao').hp);
  });
  it('does not mutate the authoritative state, history or random seed', () => {
    const b = combat(), next = battleReducer(b, attack), beforeCopy = structuredClone(b), nextCopy = structuredClone(next);
    const steps = buildPlayback(b, next, attack);
    steps[0].after.units[0].hp = 1;
    expect(b).toEqual(beforeCopy); expect(next).toEqual(nextCopy);
  });
  it('distinguishes a real miss from a hit fully absorbed by a shield', () => {
    const b = combat(); unit(b, 'zhao').accuracy = -100; unit(b, 'zhao').speed = 1;
    let steps = buildPlayback(b, battleReducer(b, attack), attack);
    expect(steps[0].hit).toBe(false); expect(steps[0].amount).toBe(0);
    unit(b, 'zhao').accuracy = 300; unit(b, 'e1').shield = 100;
    steps = buildPlayback(b, battleReducer(b, attack), attack);
    expect(steps[0].hit).toBe(true); expect(steps[0].amount).toBe(0);
    expect(unit(steps[0].after, 'e1').shield).toBeLessThan(100);
  });
  it('keeps a lethal target for the impact and retreat animation, without a counter', () => {
    const b = combat(); unit(b, 'e1').hp = 1;
    const steps = buildPlayback(b, battleReducer(b, attack), attack);
    expect(steps.map(s => s.kind)).toEqual(['strike', 'down']);
    expect(unit(steps[0].before, 'e1').hp).toBe(1); expect(unit(steps[1].before, 'e1').hp).toBe(0);
    expect(steps[1].target).toBe('e1');
  });
  it('shows the enemy approach before its strike', () => {
    const b = training(); b.phase = 'enemy'; unit(b, 'e1').x = 6; unit(b, 'e1').y = 4;
    const action = { type: 'ENEMY_STEP' } as const, next = battleReducer(b, action), steps = buildPlayback(b, next, action);
    expect(steps[0].kind).toBe('move'); expect(steps[1].kind).toBe('strike');
    expect(unit(steps[1].before, 'e1').x).toBe(unit(next, 'e1').x);
  });
  it('interpolates footsteps on legal cells while retaining finite square-grid anchors', () => {
    const b = training(), action = { type: 'MOVE', id: 'zhao', x: 5, y: 3 } as const;
    const steps = buildPlayback(b, battleReducer(b, action), action), step = steps[0];
    expect(step.path?.[0]).toEqual({ x: 3, y: 3 }); expect(step.path?.at(-1)).toEqual({ x: 5, y: 3 });
    const point = movingPoint({ ...step, progress: .225 })!;
    expect(point.x).toBeCloseTo(3.5); expect(point.y).toBe(3);
    expect(Object.values(tokenStyle('training', point)).every(v => !v.includes('NaN'))).toBe(true);
    expect(unit(step.before, 'zhao').x).toBe(3); expect(unit(step.after, 'zhao').x).toBe(5);
  });
  it('plays both healing and shield effects from the correct actor and target', () => {
    const b = createBattle(newCampaign(), 'bridge'), actor = unit(b, 'brun'), wagon = unit(b, 'wagon1');
    actor.x = wagon.x - 1; actor.y = wagon.y; wagon.hp = 20;
    const action = { type: 'COMBAT', id: actor.id, target: wagon.id, mode: 'skill' } as const;
    const steps = buildPlayback(b, battleReducer(b, action), action);
    expect(steps[0].effect).toBe('shield'); expect(steps[0].actor).toBe('brun'); expect(steps[0].target).toBe(wagon.id);
    expect(unit(steps[0].before, wagon.id).hp).toBe(20); expect(unit(steps[0].after, wagon.id).hp).toBe(28);
    expect(unit(steps[0].after, wagon.id).shield).toBe(4);
  });
  it('keeps movement on the path when a first animation frame arrives before its clock origin',()=>{
    const b=training(),action={type:'MOVE',id:'zhao',x:5,y:3} as const,step=buildPlayback(b,battleReducer(b,action),action)[0];
    for(const progress of [-.1,Number.NaN])expect(movingPoint({...step,progress})).toEqual(step.path![0]);
    expect(movingPoint({...step,progress:1.1})).toEqual(step.path!.at(-1));
  });
  it('plays potion use and a real convoy movement rather than teleporting', () => {
    const b = training(); unit(b, 'lan').hp = 10;
    const potion = { type: 'POTION', id: 'lan' } as const;
    const steps = buildPlayback(b, battleReducer(b, potion), potion);
    expect(steps[0].effect).toBe('potion'); expect(unit(steps[0].before, 'lan').hp).toBe(10); expect(unit(steps[0].after, 'lan').hp).toBe(25);
    const bridge = createBattle(newCampaign(), 'bridge'); unit(bridge, 'lan').x = 4; unit(bridge, 'lan').y = 3; unit(bridge, 'e1').hp = 0;
    unit(bridge, 'zhao').x = 5; unit(bridge, 'zhao').y = 4;
    const escort = { type: 'INTERACT', id: 'lan', what: 'escort', target: 'wagon1' } as const;
    const escortSteps = buildPlayback(bridge, battleReducer(bridge, escort), escort);
    expect(escortSteps.map(s => s.kind)).toEqual(['interact', 'move']);
    expect(escortSteps[1].actor).toBe('wagon1'); expect(escortSteps[1].path?.at(-1)?.x).toBe(7);
    expect(escortSteps[1].path?.every(point => point.y === 4)).toBe(true);
  });
  it('never replays a rewind or prior save history', () => {
    const b = combat(), next = battleReducer(b, attack);
    const rewind = { type: 'REWIND', index: 0 } as const;
    expect(buildPlayback(next, battleReducer(next, rewind), rewind)).toEqual([]);
    expect(buildPlayback(next, next, { type: 'WAIT', id: 'lan' })).toEqual([]);
  });
});
