import {describe,it,expect} from 'vitest';
import {SCENARIOS,duelDuration,sampleDuel} from '../src/scene/duel-timeline';
import type {DuelScenario} from '../src/scene/duel-timeline';
describe('two-person rehearsal timeline',()=>{
 it('holds both actors on the same impact pose for the contact pause',()=>{
  const impact=1+1.55*.53,a=sampleDuel('attack',impact+.01),b=sampleDuel('attack',impact+.06);
  expect(a.contact).toBe(true);expect(b.contact).toBe(true);expect(a.pose).toEqual(b.pose);expect(a.x).toEqual(b.x);expect(a.pose.zhao.p).toBeCloseTo(.53);expect(a.pose.bandit.clip).toBe('hit');
 });
 it('separates miss reactions, counter attacks, and a retained death pose',()=>{
  const miss=sampleDuel('dodge',2);expect(miss.pose.zhao.clip).toBe('dodge');expect(miss.contact).toBe(false);expect(miss.hit).toBe(0);expect(miss.z.zhao).toBeGreaterThan(0);
  expect(sampleDuel('counter',1.5).pose.bandit.clip).toBe('attack');const death=sampleDuel('death',duelDuration('death'));expect(death.pose.bandit).toEqual({clip:'death',p:1});
 });
 it('seeks backwards deterministically and clamps both ends for every scenario',()=>{
  for(const scenario of Object.keys(SCENARIOS) as DuelScenario[]){const expected=sampleDuel(scenario,1.2);sampleDuel(scenario,999);expect(sampleDuel(scenario,1.2)).toEqual(expected);expect(sampleDuel(scenario,-10).progress).toBe(0);expect(sampleDuel(scenario,999).progress).toBeCloseTo(1);}
 });
});
