import { prepareTeam, prepareStory, recordPartnership } from './partnership';
import { replyToSupport } from './support-echo';
import { welcomeRecruits } from './company';
import { openBeacon } from './beacon-story';
import { firstLight, chapterRoster, activeParty, isExpedition, openExpedition, openKiln, prepareExpedition } from './expedition';
import { displayName, FINAL_BONDS, ROUTES } from './finale';
import { canCertify } from './careers';
import { grantExperience } from './growth';
import { CAMP_EVENTS, HERO_IDS } from './data';
import { battleReducer, createBattle, rescuedCount } from './battle';
import type { Campaign, CampaignAction, Growth, HeroId } from './types';
import { prepared, PREPARATIONS, trainingBenefit } from './preparation';

export function newCampaign(difficulty: 'story' | 'standard' = 'standard', name = '澜'): Campaign {
  const roster = Object.fromEntries(HERO_IDS.map(id => [id, { level: 1, xp: 0, attack: 0, guard: 0, focus: 'attack' } satisfies Growth])) as Record<HeroId, Growth>;
  return { version: 1, stage: 'title', name: name.trim().slice(0, 8) || '澜', difficulty, roster,
    gold: 100, supply: 2, activities: 3, lessons: 2, taught: [], events: [], choices: {}, bonds: [],
    ward: false, restock: false, entries: ['交汇历九十年，你受聘为诸界学宫的混编队战术导师。'],
    battle: null, result: null, started: Date.now() };
}

export function campaignReducer(c: Campaign, action: CampaignAction): Campaign {
  const next = reduceCampaign(c, action);
  return next === c ? c : welcomeRecruits(next);
}
function reduceCampaign(c: Campaign, action: CampaignAction): Campaign {
  if (action.type === 'SUPPORT_REPLY') return replyToSupport(c, action);
  if (action.type === 'SUPPORT_CHOICE' || action.type === 'SUPPORT_DEPLOY') return prepareStory(c, action);
  if (action.type === 'PAIR' || action.type === 'COACH' || action.type === 'FIELD_SWAP') return prepareTeam(c, action);
  if (action.type === 'REGROUP') {
    const {party,pair}=action;
    if(c.stage!=='battle' || c.battle?.status!=='lost' || c.battle.mission==='training')return c;
    if(party.length!==6||party[0]!=='lan'||new Set(party).size!==6||!party.every(id=>chapterRoster(c).includes(id)))return c;
    if(pair && (pair.length!==2||pair[0]===pair[1]||!pair.every(id=>chapterRoster(c).includes(id))))return c;
    const prepared = c.expedition ? {...c,pair,expedition:{...c.expedition,party}} : {...c,pair,lineup:party};
    return {...prepared,battle:createBattle(prepared,c.battle.mission)};
  }
  if (action.type === 'TOGGLE_PARTY' && (c.stage === 'camp' || c.stage === 'council')) {
    const party = activeParty(c);
    if (action.hero === 'lan' || !chapterRoster(c).includes(action.hero)) return c;
    if (party.includes(action.hero)) return { ...c, lineup: party.filter(id => id !== action.hero) };
    return party.length < 6 ? { ...c, lineup: [...party, action.hero] } : c;
  }
  if (action.type === 'NEW') return { ...newCampaign(action.difficulty, action.name), stage: 'trainingIntro' };
  if (action.type === 'LOAD') return structuredClone(action.state);
  if (action.type === 'STORY_PROGRESS') {
    if (!Number.isInteger(action.index) || action.index < 0 || action.index > 200 || action.id.length > 100) return c;
    return { ...c, storyProgress: { ...c.storyProgress, [action.id]: action.index }, readStories: action.done ? [...new Set([...(c.readStories ?? []), action.id])] : c.readStories };
  }
  if(action.type==='OPEN_BEACON') return openBeacon(c);
  if(action.type==='OPEN_EXPEDITION') return openExpedition(c);
  if (['TOGGLE_PARTY','FIELD_DRILL','FIELD_LESSON','ASSIGN_CORPS','HEAT_PRIORITY','MARCH'].includes(action.type)) return prepareExpedition(c,action);
  if (action.type === 'START_MISSION') {
    if(c.expedition && (c.stage==='foundryIntro'||c.stage==='kilnIntro'||c.stage==='beaconIntro')) return {...c,stage:'battle',result:null,battle:createBattle(c,c.expedition.mission)};
    if (c.stage === 'finalIntro' && c.route) return { ...c, stage: 'battle', result: null, battle: createBattle(c, c.route) };
    if (c.stage !== 'trainingIntro' && c.stage !== 'bridgeIntro') return c;
    return { ...c, stage: 'battle', result: null, battle: createBattle(c, c.stage === 'trainingIntro' ? 'training' : 'bridge') };
  }
  if (action.type === 'BATTLE') {
    if (c.stage !== 'battle' || !c.battle) return c;
    const battle = battleReducer(c.battle, action.action);
    return battle === c.battle ? c : { ...c, battle };
  }
  if (action.type === 'REPORT_NEXT') {
    if (c.stage==='report' && c.result?.mission==='foundry') return openKiln(c);
    if (c.stage==='report' && c.result?.mission==='beacon') return {...c,stage:'beaconEnd'};
    if (c.stage==='report' && c.result?.mission==='kiln') return {...c,stage:'embersEnd'};
    if (c.stage === 'report' && c.result) return { ...c, stage: c.result.mission === 'training' ? 'camp' : c.result.mission === 'bridge' ? 'outro' : 'epilogue' };
    if (c.stage !== 'battle' || c.battle?.status !== 'won') return c;
    const b = c.battle, roster = structuredClone(c.roster), growth = [];
    for (const u of b.units.filter(u => u.side === 'ally' && u.hero)) {
      const hero = u.hero!, before = roster[hero].level, gained = u.xp + (b.mission === 'training' ? 35 : 50);
      roster[hero] = grantExperience(roster[hero], gained);
      growth.push({ hero, before, after: roster[hero].level, xp: gained });
    }
    const rescued = rescuedCount(b), fallen = b.units.filter(u => u.side === 'ally' && u.hp <= 0).length;
    const result = { mission: b.mission, ...(b.mission==='beacon' ? {firstLight:firstLight(b)} : {}), turns: b.turn, rescued, fallen, device: b.device, cache: b.cache,
      attacks: b.attacks, skills: b.skillCount, rewinds: 3 - b.rewinds, xp: b.units.filter(u => u.side === 'ally').reduce((sum, u) => sum + u.xp, 0), growth };
    const entry = isExpedition(b.mission) ? b.reason : b.mission === 'testimony' ? '听证完成，证词写入学宫公报。' : b.mission === 'warrant' ? '密令到案，粮仓恢复放行。' : b.mission === 'training' ? '混编演习结束。你们决定在正式出发前，留一个下午了解彼此。' : `断桥护送完成：${rescued}辆难民车抵达东岸。${b.device ? '取得调配器上的中枢权限印记。' : '调配器未能回收，仍需追查。'}`;
    const settled = recordPartnership(c,b);
    return { ...settled, stage: 'report', roster, result, bridgeRecord: b.mission === 'bridge' ? { rescued, device: b.device, cache: b.cache } : c.bridgeRecord, gold: c.gold + (b.mission === 'training' ? 100 : 120 + rescued * 40), supply: c.supply + (b.cache ? 2 : 0), entries: [...settled.entries, entry] };
  }
  if (action.type === 'FOCUS') {
    if (!['camp', 'council'].includes(c.stage) || c.taught.includes(action.hero) || !chapterRoster(c).includes(action.hero)) return c;
    return { ...c, roster: { ...c.roster, [action.hero]: { ...c.roster[action.hero], focus: action.focus } } };
  }
  if (action.type === 'TEACH') {
    if (c.stage !== 'camp' || c.lessons <= 0 || c.taught.includes(action.hero) || !chapterRoster(c).includes(action.hero)) return c;
    const g = c.roster[action.hero], attack = g.focus === 'attack';
    return { ...c, lessons: c.lessons - 1, taught: [...c.taught, action.hero], roster: { ...c.roster, [action.hero]: { ...g, attack: g.attack + (attack ? 1 : 0), guard: g.guard + (attack ? 0 : 1) } },
      entries: [...c.entries, `${displayName(c,action.hero)}完成${attack ? '进攻' : '守护'}研修：${trainingBenefit(action.hero, g.focus)}。`] };
  }
  if (action.type === 'EVENT') {
    if (c.stage !== 'camp' || c.activities <= 0 || c.events.includes(action.id) || !CAMP_EVENTS.some(e => e.id === action.id) || ![0, 1].includes(action.choice)) return c;
    const next = { ...c, activities: c.activities - 1, events: [...c.events, action.id], choices: { ...c.choices, [action.id]: action.choice }, bonds: [...c.bonds], entries: [...c.entries] };
    const event = CAMP_EVENTS.find(e => e.id === action.id)!;
    if (action.id === 'hermione-liang') { if (action.choice === 0) next.ward = true; else next.supply += 2; }
    else next.bonds.push(action.id);
    next.entries.push(`${event.title}：${event.results[action.choice]}`);
    return next;
  }
  if (action.type === 'RESTOCK') {
    return campaignReducer(c, { type: 'PREPARE', item: 'medicine' });
  }
  if (action.type === 'FUNDRAISE') {
    if (c.stage !== 'camp' || c.activities <= 0 || c.fundraised) return c;
    return { ...c, activities: c.activities - 1, fundraised: true, gold: c.gold + 30, supply: c.supply + 2, entries: [...c.entries, '联络志愿者援助：获得30通货、2补给。这个下午少了一次交流，但车队多了一份保障。'] };
  }
  if (action.type === 'PREPARE') {
    const item = PREPARATIONS[action.item], items = prepared(c);
    if (!item || c.stage !== 'camp' || items.length >= 2 || items.includes(action.item) || c.gold < item.gold || c.supply < item.supply) return c;
    return { ...c, gold: c.gold - item.gold, supply: c.supply - item.supply, preparations: [...items, action.item], restock: c.restock || action.item === 'medicine', entries: [...c.entries, `战备完成：${item.name}。${item.description}`] };
  }
  if (action.type === 'OPEN_COUNCIL') {
    if (c.stage !== 'complete' || c.result?.mission !== 'bridge') return c;
    const { rescued, device, cache } = c.result;
    return { ...c, stage: 'council', lessons: 1, bridgeRecord: { rescued, device, cache }, battle: null };
  }
  if (action.type === 'MENTOR') {
    if (c.stage !== 'council' || c.lessons <= 0 || c.gold < 60 || !chapterRoster(c).includes(action.hero) || c.taught.includes(action.hero)) return c;
    const g = c.roster[action.hero];
    return { ...c, lessons: c.lessons - 1, gold: c.gold - 60, taught: [...c.taught, action.hero],
      roster: { ...c.roster, [action.hero]: { ...g, [g.focus]: g[g.focus] + 1 } },
      entries: [...c.entries, `${displayName(c, action.hero)}完成战后补训，取得职业认证资格。`] };
  }
  if (action.type === 'CERTIFY') {
    if (!canCertify(c, action.hero, action.career)) return c;
    const g = c.roster[action.hero];
    return { ...c, roster: { ...c.roster, [action.hero]: { ...g, career: action.career } } };
  }
  if (action.type === 'DEEPEN') {
    if (c.stage !== 'council' || c.advancedBond || !c.bonds.includes(action.bond) || !Object.hasOwn(FINAL_BONDS, action.bond)) return c;
    const story = FINAL_BONDS[action.bond as keyof typeof FINAL_BONDS];
    return { ...c, advancedBond: action.bond, entries: [...c.entries, `支援B · ${story.title}。${story.text}`] };
  }
  if (action.type === 'CHOOSE_ROUTE') {
    if (c.stage !== 'council' || activeParty(c).length !== 6 || !Object.hasOwn(ROUTES, action.route)) return c;
    return { ...c, route: action.route, stage: 'finalIntro', entries: [...c.entries, `议事决定 · ${ROUTES[action.route].name}。`] };
  }
  if (action.type === 'DEPART' && c.stage === 'camp' && activeParty(c).length === 6) return { ...c, stage: 'bridgeIntro' };
  if (action.type === 'FINISH' && c.stage === 'outro') return campaignReducer({ ...c, stage: 'complete' }, { type: 'OPEN_COUNCIL' });
  if (action.type === 'FINISH' && (c.stage === 'epilogue' || c.stage==='embersEnd' || c.stage==='beaconEnd')) return { ...c, stage: 'complete' };
  return c;
}
