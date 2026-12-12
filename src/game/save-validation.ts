import { WAVES, companyChapter, isRecruit } from './company';
import { knownStory, supportStory } from './support-stories';
import { CAREERS, isCareer, levelEligible } from './careers';
import { experienceStep, levelCap } from './growth';
import type { Campaign } from './types';
import { ALL_HERO_IDS, HERO_IDS, PORTRAIT_NAMES } from './data';

type RecordValue = Record<string, unknown>;
export const record = (v: unknown): v is RecordValue => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max = 4000) => typeof v === 'string' && v.length <= max;
const integer = (v: unknown, max = 1_000_000, min = 0) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const oneOf = (v: unknown, values: readonly unknown[]) => values.includes(v);
const strings = (v: unknown, max = 300) => Array.isArray(v) && v.length <= max && v.every(x => text(x));
const point = (v: unknown) => record(v) && integer(v.x, 13) && integer(v.y, 9);
const optional = (v: unknown, check: (value: unknown) => boolean) => v === undefined || check(v);
const validDuo = (v:unknown, members:readonly unknown[]) => Array.isArray(v) && v.length===2 &&
  v[0]!==v[1] && v.every(id=>members.includes(id));
const choices = (v: unknown) => record(v) && Object.entries(v).length <= 30 && Object.entries(v).every(([k, x]) => text(k, 100) && oneOf(x, [0, 1]));
const preparations = (v: unknown) => Array.isArray(v) && v.length <= 2 && new Set(v).size === v.length && v.every(x => oneOf(x, ['medicine', 'barrier', 'scout']));

function validUnit(v: unknown) {
  if (!record(v) || !text(v.id, 80) || !text(v.name, 80) || !text(v.role, 100) || !text(v.weapon, 100)) return false;
  if (!oneOf(v.side, ['ally', 'enemy', 'neutral']) || !oneOf(v.portrait, Object.keys(PORTRAIT_NAMES)) || !oneOf(v.ai, ['guard', 'hunt', 'sabotage'])) return false;
  if (!optional(v.hero, x => oneOf(x, ALL_HERO_IDS)) || !point(v) || !(v.start === null || point(v.start))) return false;
  if (v.career !== undefined && (v.side !== 'ally' || !v.hero || !isCareer(v.career) || v.role !== CAREERS[v.career].name)) return false;
  if (v.turnDistance !== undefined && (!v.moved || !integer(v.turnDistance, Number(v.move), 1) ||
    record(v.start) && v.turnDistance !== Math.abs(Number(v.x)-Number(v.start.x)) + Math.abs(Number(v.y)-Number(v.start.y)))) return false;
  if (v.artUses !== undefined && (!v.career || !integer(v.artUses, 1))) return false;
  if (!['hp', 'maxHp', 'power', 'skill', 'speed', 'luck', 'def', 'res', 'move', 'durability', 'maxDurability', 'skills', 'maxSkills', 'potions', 'weight', 'accuracy', 'crit', 'xp', 'shield', 'disarm', 'root', 'burn'].every(k => integer(v[k], 10000))) return false;
  if (Number(v.maxHp) < 1 || Number(v.hp) > Number(v.maxHp) || Number(v.durability) > Number(v.maxDurability) || Number(v.skills) > Number(v.maxSkills) || Number(v.move) > 30) return false;
  if (!Array.isArray(v.range) || v.range.length !== 2 || !v.range.every(x => integer(x, 20)) || v.range[0] > v.range[1]) return false;
  return ['moved', 'acted', 'escaped', 'magic'].every(k => typeof v[k] === 'boolean') && optional(v.armorBreak, x => integer(x, 10)) && optional(v.strength, x => integer(x, 10000)) && optional(v.training, x => oneOf(x, ['attack', 'guard']));
}

function validVisual(v: unknown, ids: Set<unknown>, spentArts: Set<unknown>) {
  if (!record(v) || !oneOf(v.kind, ['move', 'strike', 'heal', 'damage', 'interact', 'wait'])) return false;
  if (!['actor', 'target'].every(k => optional(v[k], x => ids.has(x)))) return false;
  if (!optional(v.mode, x => oneOf(x, ['attack', 'skill', 'art'])) || !optional(v.effect, x => oneOf(x, ['disarm', 'root', 'burn', 'shield', 'break']))) return false;
  if (v.mode === 'art' && (!spentArts.has(v.actor) || !oneOf(v.kind,['strike','heal','damage']))) return false;
  if (!optional(v.interaction, x => oneOf(x, ['device', 'cache', 'escort', 'exit', 'potion','valve','rally']))) return false;
  if (!['hp', 'shield'].every(k => optional(v[k], x => integer(x, 10000))) || !['hit', 'critical'].every(k => optional(v[k], x => typeof x === 'boolean'))) return false;
  if (!['from', 'to'].every(k => optional(v[k], point))) return false;
  if (v.kind === 'move') return ids.has(v.actor) && point(v.from) && point(v.to);
  if (v.kind === 'strike' || v.kind === 'heal') return ids.has(v.actor) && ids.has(v.target) && integer(v.hp, 10000);
  if (v.kind === 'damage') return ids.has(v.target) && integer(v.hp, 10000);
  return ids.has(v.actor);
}

export function validCore(v: unknown): boolean {
  if (!record(v) || !oneOf(v.mission, ['training', 'bridge', 'testimony', 'warrant','foundry','kiln','beacon']) || !oneOf(v.phase, ['player', 'enemy']) || !oneOf(v.status, ['playing', 'won', 'lost']) || !oneOf(v.difficulty, ['story', 'standard']) || !text(v.reason)) return false;
  if (!integer(v.turn, 1000, 1) || !integer(v.cursor, 30) || !integer(v.seed, 0xffffffff) || !['serial', 'attacks', 'skillCount'].every(k => integer(v[k]))) return false;
  if (!['device', 'cache', 'reinforcements'].every(k => typeof v[k] === 'boolean') || !strings(v.support, 20)) return false;
  if (!Array.isArray(v.units) || v.units.length < 1 || v.units.length > 30 || !v.units.every(validUnit)) return false;
  const ids = new Set(v.units.map(u => (u as RecordValue).id));
  const spentArts = new Set(v.units.filter(u=>record(u)&&u.artUses===0).map(u=>u.id));
  const fielded = v.units.filter(u=>record(u)&&u.side==='ally').map(u=>u.id);
  if (v.elites!==undefined && (v.elites!==true || v.difficulty!=='standard' || !oneOf(v.mission,['bridge','warrant','foundry','kiln','beacon']))) return false;
  if (!optional(v.partners,p=>record(p) && validDuo(p.pair,fielded) && integer(p.tier,3) && typeof p.cooperated==='boolean')) return false;
  if (record(v.partners) && v.partners.vow!==undefined &&
      (!oneOf(v.partners.vow,[0,1]) || !supportStory(v.partners.pair as unknown[]))) return false;
  if (v.mission === 'testimony' && !v.units.some(u => record(u) && u.id === 'witness' && u.side === 'neutral')) return false;
  if (v.mission === 'warrant' && !v.units.some(u => record(u) && u.id === 'courier' && u.side === 'enemy')) return false;
  if (oneOf(v.mission,['foundry','kiln','beacon'])) {
    const f=v.field;
    if(!record(f) || !oneOf(f.corps,['engineers','medics']) || !oneOf(f.priority,['ward','pump']) || !integer(f.charges,2) || !integer(f.held,2)) return false;
    if (f.staged !== undefined && (f.staged !== true || v.difficulty !== 'standard')) return false;
    if (f.carrier !== undefined && (v.mission !== 'foundry' || !f.staged || !fielded.includes(f.carrier))) return false;
    if (f.pushed !== undefined && (v.mission !== 'kiln' || !f.staged || !integer(f.pushed, Number(v.turn), 1))) return false;
    const allowed=v.mission==='foundry'?(f.staged?['north','south','gauge']:['north','south']):v.mission==='beacon'?['north','south','rescue','signal']:[f.priority==='ward'?'south':'north'];
    if(!Array.isArray(f.opened)||new Set(f.opened).size!==f.opened.length||!f.opened.every(n=>oneOf(n,allowed))) return false;
    if(v.mission==='kiln'&&!ids.has('overseer')) return false;
    if (f.staged && v.mission === 'foundry') {
      const both = f.opened.includes('north') && f.opened.includes('south');
      if (both !== (f.carrier !== undefined) || f.opened.includes('gauge') !== (v.status === 'won')) return false;
      if (v.status === 'won' && (!both || f.opened.at(-1) !== 'gauge')) return false;
    }
    if (v.mission === 'kiln') {
      const cart = v.units.find((u) => record(u) && u.id === 'heater');
      if (!!f.staged !== !!cart) return false;
      if (cart) {
        if (cart.side !== 'neutral' || cart.escaped || cart.portrait !== 'wagon') return false;
        if (v.status !== 'lost' && !cart.hp) return false;
        if (v.status === 'won' && Math.abs(cart.x - 10) + Math.abs(cart.y - (f.priority === 'ward' ? 7 : 2)) > 1) return false;
      }
    }
    if (v.mission==='beacon') {
      const opened = f.opened;
      if (!ids.has('fogmaster') || !integer(f.held, f.staged ? 1 : 0) || opened.includes('rescue')!==v.cache) return false;
      if (f.held && (!opened.includes('north') || !opened.includes('south'))) return false;
      if (f.staged && v.status === 'won' && !f.held) return false;
      if (opened.includes('signal')!==(v.status==='won')) return false;
      if (v.status==='won' && (opened.at(-1)!=='signal' || !opened.includes('north') || !opened.includes('south'))) return false;
    }
  } else if(v.field!==undefined) return false;
  if (ids.size !== v.units.length || !ids.has('lan')) return false;
  if (!Array.isArray(v.logs) || v.logs.length > 100 || !v.logs.every(l => record(l) && integer(l.id) && Number(l.id) <= Number(v.serial) && text(l.text) && oneOf(l.kind, ['info', 'attack', 'heal', 'danger', 'success']) && ['unit', 'target'].every(k => optional(l[k], x => ids.has(x))) && optional(l.amount, x => integer(x, 10000)) && optional(l.visual, x => validVisual(x, ids, spentArts)))) return false;
  return optional(v.tactics, x => record(x) && choices(x.choices) && preparations(x.preparations) && integer(x.pulseTurn, 100) && integer(x.reinforcementTurn, 100) && typeof x.warned === 'boolean' && strings(x.callbacks, 30));
}

export function validCampaign(c: unknown): boolean {
  if (!record(c) || c.version !== 1 || !oneOf(c.stage, ['trainingIntro', 'battle', 'report', 'camp', 'bridgeIntro', 'outro', 'complete', 'council', 'finalIntro', 'epilogue','expeditionCamp','foundryIntro','kilnIntro','embersEnd','beaconIntro','beaconEnd']) || !text(c.name, 80) || !oneOf(c.difficulty, ['story', 'standard']) || !record(c.roster)) return false;
  const roster = c.roster;
  const chapter = companyChapter(c as unknown as Campaign);
  const permitted = new Set<unknown>([...HERO_IDS, ...(chapter >= 3 ? ['liang','hermione'] : []), ...(chapter >= 4 ? ['eve'] : []), ...WAVES.slice(0,chapter).flat()]);
  const validParty = (p: unknown) => Array.isArray(p) && p.length >= 1 && p.length <= 6 && p[0] === 'lan' &&
    new Set(p).size === p.length && p.every(id => permitted.has(id) && Object.hasOwn(roster,id));
  if (c.lineup !== undefined && (!validParty(c.lineup) || chapter < 1 || !(c.lineup as string[]).every(id => HERO_IDS.includes(id as typeof HERO_IDS[number]) || isRecruit(id) && WAVES.slice(0,2).flat().includes(id)) ||
    (!oneOf(c.stage,['camp','council']) && (c.lineup as unknown[]).length !== 6))) return false;
  const ex=c.expedition;
  const hasEx=ex!==undefined;
  if (hasEx) {
    if (!record(ex) || !c.route || !c.bridgeRecord || !oneOf(ex.mission,['foundry','kiln','beacon']) || !oneOf(ex.corps,['engineers','medics']) || !oneOf(ex.priority,['ward','pump'])) return false;
    if (!Array.isArray(ex.party) || !validParty(ex.party)) return false;
    if(!oneOf(c.stage,['expeditionCamp','foundryIntro','kilnIntro','embersEnd','beaconIntro','beaconEnd','battle','report','complete'])) return false;
    if(!optional(ex.drills,d=>record(d) && Object.entries(d).every(([k,v])=>(k==='foundry'||k==='kiln'&&ex.mission!=='foundry'||k==='beacon'&&ex.mission==='beacon')&&oneOf(v,['signal','shelter'])))) return false;
    if (c.stage!=='expeditionCamp' && ex.party.length!==6) return false;
    if (!optional(ex.lesson,id=>permitted.has(id) && Object.hasOwn(roster,id as string))) return false;
    if(c.stage==='foundryIntro'&&ex.mission!=='foundry'||oneOf(c.stage,['kilnIntro','embersEnd'])&&ex.mission!=='kiln'||oneOf(c.stage,['beaconIntro','beaconEnd'])&&ex.mission!=='beacon') return false;
  } else if (oneOf(c.stage,['expeditionCamp','foundryIntro','kilnIntro','embersEnd','beaconIntro','beaconEnd'])) return false;
  const required = Object.keys(roster);
  if (!optional(c.pair,p=>chapter>0 && validDuo(p,required))) return false;
  if (!optional(c.supportChoices, v=>record(v) && Object.entries(v).every(([key,choice])=>{
    const story=knownStory(key,required);
    return !!story && chapter>=story.chapter && oneOf(choice,[0,1]);
  }))) return false;
  const vows = record(c.supportChoices) ? c.supportChoices : {};
  if (!optional(c.supportChapters, v=>record(v) && Object.entries(v).every(([id,at])=>{
    const story=knownStory(id,required);
    return !!story && Object.hasOwn(vows,id) && integer(at,chapter,story.chapter);
  }))) return false;
  if (!optional(c.supportReplies, v=>record(v) && Object.entries(v).every(([id,reply])=>{
    const story=knownStory(id,required);
    if (!story || !Object.hasOwn(vows,id) || !record(reply) || !oneOf(reply.choice,[0,1])) return false;
    const start=record(c.supportChapters) ? Number(c.supportChapters[id] ?? story.chapter) : story.chapter;
    const key=[...story.pair].sort().join('/');
    const total=record(c.sharedVictories) ? Number(c.sharedVictories[key] ?? 0) : 0;
    return integer(reply.chapter,chapter,Math.min(start+1,5)) && integer(reply.victories,Math.min(total,Number(reply.chapter)-1));
  }))) return false;
  if (!optional(c.coachedChapters,v=>Array.isArray(v) && new Set(v).size===v.length && v.every(n=>integer(n,chapter,2)))) return false;
  if (!optional(c.sharedVictories,v=>record(v) && Object.entries(v).every(([key,count])=>{
    const pair=key.split('/');
    return validDuo(pair,required) && pair[0]<pair[1] && integer(count,chapter,1);
  }) && Object.values(v).reduce<number>((sum,count)=>sum+Number(count),0)<=chapter))return false;
  if (!HERO_IDS.every(id => required.includes(id)) || (hasEx && !['hermione','liang', ...(chapter >= 4 ? ['eve'] : [])].every(id => required.includes(id))) || required.some(id => !permitted.has(id))) return false;
  if (!required.every(id => {
    const g = roster[id];
    if (!record(g) || !integer(g.level, levelCap, 1) || !integer(g.xp, experienceStep - 1) || !['attack','guard'].every(k => integer(g[k],10000)) || !oneOf(g.focus,['attack','guard'])) return false;
    return g.career === undefined || (isCareer(g.career) && Array.isArray(c.taught) && c.taught.includes(id) && levelEligible(g.career, chapter, Number(g.level)));
  })) return false;
  if (!['gold', 'supply', 'activities', 'lessons'].every(k => integer(c[k])) || !integer(c.started, Number.MAX_SAFE_INTEGER)) return false;
  if (!['taught', 'events', 'bonds', 'entries'].every(k => strings(c[k])) || !choices(c.choices) || !['ward', 'restock'].every(k => typeof c[k] === 'boolean')) return false;
  if (!(c.taught as unknown[]).every(id => oneOf(id, required)) || new Set(c.taught as unknown[]).size !== (c.taught as unknown[]).length) return false;
  if (!optional(c.preparations, preparations) || !optional(c.fundraised, x => typeof x === 'boolean') || !optional(c.readStories, strings) || !optional(c.storyProgress, x => record(x) && Object.keys(x).length <= 50 && Object.entries(x).every(([k, n]) => text(k, 100) && integer(n, 200)))) return false;
  if (!optional(c.route, x => oneOf(x, ['testimony', 'warrant'])) || !optional(c.advancedBond, x => oneOf(x, ['harry-zhao', 'natasha-brun']) && (c.bonds as unknown[]).includes(x))) return false;
  if (!optional(c.bridgeRecord, r => record(r) && integer(r.rescued, 2, 1) && typeof r.device === 'boolean' && typeof r.cache === 'boolean')) return false;
  if (oneOf(c.stage, ['council', 'finalIntro', 'epilogue','expeditionCamp','foundryIntro','kilnIntro','embersEnd','beaconIntro','beaconEnd']) && !c.bridgeRecord) return false;
  if (c.stage === 'finalIntro' && !c.route) return false;
  const compatibleCore = (core: RecordValue) => {
    if (record(c.battle) && c.battle.elites!==core.elites) return false;
    if (core.elites && core.difficulty!==c.difficulty) return false;
    if (!Array.isArray(core.units)) return false;
    const allies = core.units.filter(u=>record(u)&&u.side==='ally');
    if (record(core.partners)) {
      const story=supportStory(core.partners.pair as unknown[]);
      const vow=story && record(c.supportChoices) ? c.supportChoices[story.id] : undefined;
      if (core.partners.vow!==vow) return false;
    }
    if (c.stage==='battle') {
      // Old battles store the original two certifications on the roster only.
      if (!allies.every(unit => {
        const growth = roster[unit.id];
        if (!record(growth)) return false;
        if (unit.career !== undefined) return unit.career === growth.career;
        return growth.career === undefined || growth.career === 'ranger' || growth.career === 'warden';
      })) return false;
      const pair=Array.isArray(c.pair) && c.pair.every(id=>allies.some(a=>a.id===id)) ? c.pair : undefined;
      if (pair) {
        const key=[...pair].sort().join('/');
        const count=record(c.sharedVictories) ? Number(c.sharedVictories[key] ?? 0) : 0;
        if (!record(core.partners) || !Array.isArray(core.partners.pair) || core.partners.pair.join('/')!==pair.join('/') || core.partners.tier!==Math.min(3,count)) return false;
      } else if (core.partners!==undefined) return false;
    }
    if (!allies.every(u=>u.hero===u.id&&oneOf(u.hero,required))) return false;
    if (!record(ex)) {
      if (oneOf(core.mission,['foundry','kiln','beacon'])) return false;
      const fielded = core.mission === 'training' ? HERO_IDS.slice(0,4) : c.lineup ?? HERO_IDS;
      return c.stage !== 'battle' || Array.isArray(fielded) && allies.length === fielded.length && allies.every(u => fielded.includes(u.id));
    }
    if (record(c.battle) && record(c.battle.field) && record(core.field) && core.field.staged !== c.battle.field.staged) return false;
    const party=ex.party as unknown[];
    return core.mission===ex.mission && record(core.field) && core.field.corps===ex.corps && core.field.priority===ex.priority &&
      allies.length===party.length && allies.every(u=>party.includes(u.id));
  };
  if (c.battle !== null) {
    if (!validCore(c.battle) || !record(c.battle) || !Array.isArray(c.battle.past) || c.battle.past.length > 48 || !integer(c.battle.rewinds, 3)) return false;
    if (oneOf(c.battle.mission, ['testimony', 'warrant']) && (c.battle.mission !== c.route || !c.bridgeRecord)) return false;
    if (!compatibleCore(c.battle)) return false;
    if (oneOf(c.battle.mission,['foundry','kiln','beacon']) && (!record(ex) || ex.mission!==c.battle.mission || !record(c.battle.field) || ex.corps!==c.battle.field.corps || ex.priority!==c.battle.field.priority)) return false;
    if (Array.isArray(c.battle.units) && c.battle.units.some(u=>record(u)&&u.hero!==undefined&&!oneOf(u.hero,required))) return false;
    if (!c.battle.past.every(p => record(p) && text(p.label) && validCore(p.core) && record(p.core) && compatibleCore(p.core) && p.core.mission === (c.battle as RecordValue).mission)) return false;
  }
  if (c.stage === 'battle' && !c.battle) return false;
  if (c.result !== null) {
    const r = c.result;
    if (!record(r) || !oneOf(r.mission, ['training', 'bridge', 'testimony', 'warrant','foundry','kiln','beacon']) || !['turns', 'rescued', 'fallen', 'attacks', 'skills', 'rewinds', 'xp'].every(k => integer(r[k])) || !['device', 'cache'].every(k => typeof r[k] === 'boolean')) return false;
    if (oneOf(r.mission, ['testimony', 'warrant']) && (r.mission !== c.route || !c.bridgeRecord)) return false;
    if(oneOf(r.mission,['foundry','kiln','beacon']) && !hasEx) return false;
    if(record(ex) && (c.stage==='report'||c.stage==='complete'||c.stage==='embersEnd'||c.stage==='beaconEnd') && (r.mission!==ex.mission||(c.stage!=='report'&&!oneOf(r.mission,['kiln','beacon'])))) return false;
    if(c.stage==='embersEnd' && r.mission!=='kiln') return false;
    if(r.mission==='beacon') {
      if(!oneOf(c.stage,['report','beaconEnd','complete']) || !oneOf(r.firstLight,['north','south'])) return false;
      if(!record(c.battle) || c.battle.status!=='won' || c.battle.cache!==r.cache || !record(c.battle.field) ||
        !Array.isArray(c.battle.field.opened) || c.battle.field.opened.find(n=>n==='north'||n==='south')!==r.firstLight) return false;
    } else if(r.firstLight!==undefined || c.stage==='beaconEnd') return false;
    if ((c.stage === 'outro' || c.stage === 'complete' && !c.route) && r.mission !== 'bridge') return false;
    if (!optional(r.growth, x => Array.isArray(x) && x.length <= 6 &&
      x.every(g => record(g) && oneOf(g.hero, required) && integer(g.before,levelCap,1) &&
        integer(g.after,levelCap,Number(g.before)) && integer(g.xp,10050)) &&
      new Set(x.map(g=>g.hero)).size===x.length)) return false;
  }
  if (c.stage === 'epilogue' && (!record(c.result) || c.result.mission !== c.route)) return false;
  return !oneOf(c.stage, ['report', 'outro', 'complete', 'epilogue','embersEnd','beaconEnd']) || c.result !== null;
}
