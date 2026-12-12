import { welcomeRecruits } from '../src/game/company';
import { HERO_IDS } from '../src/game/data';
import { describe, expect, it } from 'vitest';
import { battleReducer, createBattle, supportFor } from '../src/game/battle';
import { newCampaign, campaignReducer } from '../src/game/campaign';
import { decodeSave, encodeSave } from '../src/game/storage';
import { planNext } from './strategy';
import type { Battle, Campaign, FinalMission } from '../src/game/types';

function win(battle: Battle) {
  for (let i = 0; battle.status === 'playing' && i < 500; i++) {
    const next = battleReducer(battle, planNext(battle)!);
    expect(next).not.toBe(battle);
    battle = next;
  }
  expect(battle.status, battle.reason).toBe('won');
  return battle;
}
function settle(c: Campaign) {
  return campaignReducer(campaignReducer({ ...c, battle: win(c.battle!) }, { type: 'REPORT_NEXT' }), { type: 'REPORT_NEXT' });
}
function council(difficulty: Campaign['difficulty']): Campaign {
  let c = campaignReducer(newCampaign(), { type: 'NEW', difficulty, name: '荻' });
  c = settle(campaignReducer(c, { type: 'START_MISSION' }));
  c = campaignReducer(c, { type: 'TEACH', hero: 'zhao' });
  c = campaignReducer(c, { type: 'CERTIFY', hero: 'zhao', career: 'warden' });
  c = campaignReducer(c, { type: 'EVENT', id: 'harry-zhao', choice: 1 });
  c = campaignReducer(c, { type: 'DEPART' });
  c = settle(campaignReducer(c, { type: 'START_MISSION' }));
  expect(c.stage).toBe('outro');
  return campaignReducer(c, { type: 'FINISH' });
}

describe('the academy campaign', () => {
  for (const difficulty of ['story', 'standard'] as const) {
    for (const route of ['testimony', 'warrant'] as const) {
      it(`plays from enrolment to the ${route} ending on ${difficulty}`, () => {
        let c = council(difficulty);
        expect(c.stage).toBe('council');
        c = campaignReducer(c, { type: 'DEEPEN', bond: 'harry-zhao' });
        c = campaignReducer(c, { type: 'CHOOSE_ROUTE', route });
        c = campaignReducer(c, { type: 'START_MISSION' });
        expect(c.battle!.mission).toBe(route);
        expect(decodeSave(encodeSave(c))).toEqual(c);
        c = settle(c);
        expect(c.stage).toBe('epilogue');
        expect(c.result!.mission).toBe(route);
        expect(campaignReducer(c, { type: 'REPORT_NEXT' })).toBe(c);
        const ending=decodeSave(encodeSave(campaignReducer(c, { type: 'FINISH' })))!;
        expect(ending.stage).toBe('complete');
        expect(campaignReducer(ending,{type:'OPEN_EXPEDITION'}).expedition?.mission).toBe('foundry');
      });
    }
  }
  it('accepts old completed bridge saves and funds one additional qualification', () => {
    const legacy = { ...council('story'), stage: 'complete' as const, bridgeRecord: undefined };
    const sixHeroRoster = Object.fromEntries(HERO_IDS.map(id => [id,legacy.roster[id]]));
    const c = campaignReducer(decodeSave(JSON.stringify({ format:'worlds-oath',version:2,state:{...legacy,roster:sixHeroRoster} }))!, { type: 'OPEN_COUNCIL' });
    const mentor = campaignReducer(c, { type:'MENTOR', hero:'lan' });
    expect(mentor.gold).toBe(c.gold-60); expect(mentor.lessons).toBe(0);
    expect(campaignReducer(mentor,{type:'MENTOR', hero:'nezha'})).toBe(mentor);
    expect(campaignReducer(c,{type:'CERTIFY', hero:'lan',career:'warden'})).toBe(c);
    const certified = campaignReducer(mentor,{type:'CERTIFY', hero:'lan',career:'ranger'});
    expect(campaignReducer(certified,{type:'CERTIFY', hero:'lan',career:'ranger'})).toBe(certified);
    const unit = createBattle(certified,'warrant').units[0], baseline=createBattle(mentor,'warrant').units[0];
    expect(unit.move).toBe(baseline.move+1); expect(unit.accuracy).toBe(baseline.accuracy+5);
    const guard = createBattle(campaignReducer(certified,{type:'CERTIFY',hero:'lan',career:'warden'}),'warrant').units[0];
    expect(guard.move).toBe(baseline.move); expect(guard.res).toBe(baseline.res+2);
  });
  it('carries field evidence and close-range B support into both branches', () => {
    const c = council('standard');
    const advanced = campaignReducer(c,{type:'DEEPEN',bond:'harry-zhao'});
    const battle=createBattle(advanced,'testimony'), h=battle.units.find(u=>u.id==='harry')!, z=battle.units.find(u=>u.id==='zhao')!;
    h.x=z.x-1; h.y=z.y;
    expect(supportFor(battle,h)).toEqual({hit:5,defense:3});
    h.x=0; expect(supportFor(battle,h)).toEqual({hit:0,defense:0});
    const less = { ...c, bridgeRecord:{rescued:1,device:false,cache:false} };
    expect(battle.units.find(u=>u.id==='witness')!.shield).toBe(8);
    expect(createBattle(less,'testimony').units.find(u=>u.id==='witness')!.shield).toBe(0);
    expect(createBattle(less,'warrant').units.find(u=>u.id==='courier')!.shield).toBe(10);
  });
  it('round trips compact checkpoint history and rejects invalid table references', () => {
    let c: Campaign = { ...newCampaign(), stage: 'battle' };
    const battle=win(createBattle(c,'bridge'));
    c={...c,battle};
    const raw=encodeSave(c), wrapper=JSON.parse(raw);
    expect(wrapper.version).toBe(3);
    expect(raw.length).toBeLessThan(JSON.stringify(c).length/2);
    const decoded=decodeSave(raw)!;
    expect(decoded).toEqual(welcomeRecruits(c));
    expect(battleReducer(decoded.battle!,{type:'REWIND',index:0})).toEqual(battleReducer(battle,{type:'REWIND',index:0}));
    wrapper.state.battle.past[0].core.units[0]=wrapper.tables.units.length;
    expect(decodeSave(JSON.stringify(wrapper))).toBeNull();
  });
  it.each(['warrant','testimony'] as FinalMission[])('%s respects the final clock and can rewind it', mission => {
    const b=createBattle(newCampaign(),mission);
    b.turn=mission==='warrant'?5:4;
    b.units.filter(u=>u.side==='enemy').forEach(u=>{u.move=0;u.durability=0});
    let after=battleReducer(b,{type:'END_TURN'});
    while(after.phase==='enemy' && after.status==='playing') after=battleReducer(after,{type:'ENEMY_STEP'});
    expect(after.status).toBe(mission==='warrant'?'lost':'won');
    const rewind=battleReducer(after,{type:'REWIND',index:0});
    expect(rewind.status).toBe('playing'); expect(rewind.turn).toBe(b.turn);
  });
  it.each(['witness','lan'])('losing %s ends the hearing before the final bell', id=>{
    const b=createBattle(newCampaign(),'testimony');
    const target=b.units.find(u=>u.id===id)!; target.hp=1; target.shield=0;
    const enemy=b.units.find(u=>u.id==='gate1')!; enemy.x=target.x+1;enemy.y=target.y;enemy.move=0;enemy.accuracy=200;enemy.power=100;
    b.turn=4; b.phase='enemy'; expect(battleReducer(b,{type:'ENEMY_STEP'}).status).toBe('lost');
  });
});
