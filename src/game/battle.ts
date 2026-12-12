import { partnerBonus, partnerNearby, partnership } from './partnership';
import { storyChoice, vowStatus } from './support-stories';
import { eliteChanges, eliteStrike } from './elites';
import { specialtyPower, specialtyText } from './harbor-crews';
import { TACTIC_TEXT } from './company';
import { COLS, HEROES, HERO_IDS, MISSION_INFO, ROWS, terrainAt } from './data';
import type { Battle, BattleAction, BattleCore, BattleLog, Campaign, CombatForecast, Skill, HeroId, MissionId, Mode, Point, Unit } from './types';
import { CORPS, missionBriefing, beaconTideRows, fieldStories, fieldNodes, firstLight, isExpedition, operable, rallyRecipients, rescueDeadline } from './expedition';
import type { FieldNode } from './expedition';
import { bothLights, cartDelivered, cartDestination, cartProgress, heaterCart, relayPosts, staffed } from './expedition';
import { careerBonus, CAREERS } from './careers';
import { levelGains } from './growth';
import { abilityFor, artUses, equipmentCost, hitStatus, isAid } from './career-arts';
import { prepared } from './preparation';
import { enemyOrder, gridLabel, postPositions } from './enemy-tactics';

export const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const key = (p: Point) => `${p.x},${p.y}`;
export const alive = (u: Unit) => u.hp > 0 && !u.escaped;
const clone = <T,>(value: T): T => structuredClone(value);
export const at = (b: BattleCore, p: Point) => b.units.find(u => alive(u) && u.x === p.x && u.y === p.y);
export const passable = (b: BattleCore, p: Point) => !['water', 'wall'].includes(terrainAt(b.mission, p.x, p.y));
const neighbors = (p: Point) => [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }];
export const available = (b: BattleCore, u: Unit) => b.status === 'playing' && b.phase === 'player' && u.side === 'ally' && alive(u) && !u.acted;

export function movement(b: BattleCore, unit: Unit, budget = unit.root > 0 ? 0 : unit.move): Map<string, number> {
  const visited = new Map<string, number>([[key(unit), 0]]);
  const queue: Point[] = [{ x: unit.x, y: unit.y }];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i], cost = visited.get(key(p))!;
    if (cost >= budget) continue;
    for (const n of neighbors(p)) {
      if (!passable(b, n) || visited.has(key(n))) continue;
      const occupant = at(b, n);
      if (occupant && occupant.id !== unit.id && (occupant.side !== unit.side || occupant.side === 'neutral')) continue;
      visited.set(key(n), cost + 1);
      queue.push(n);
    }
  }
  return new Map([...visited].filter(([k]) => {
    const [x, y] = k.split(',').map(Number), occupant = at(b, { x, y });
    return !occupant || occupant.id === unit.id;
  }));
}

export function lineClear(b: BattleCore, a: Point, target: Point): boolean {
  let x = a.x, y = a.y;
  const dx = Math.abs(target.x - x), dy = Math.abs(target.y - y);
  const sx = x < target.x ? 1 : -1, sy = y < target.y ? 1 : -1;
  let error = dx - dy;
  while (x !== target.x || y !== target.y) {
    const e = error * 2;
    if (e > -dy) { error -= dy; x += sx; }
    if (e < dx) { error += dx; y += sy; }
    if ((x !== target.x || y !== target.y) && terrainAt(b.mission, x, y) === 'wall') return false;
  }
  return true;
}
export function rangeFor(u: Unit, mode: Mode): [number, number] {
  if (mode === 'art') return abilityFor(u,mode)?.range ?? [0,0];
  if (mode !== 'skill' || !u.hero) return u.range;
  const [min, max] = HEROES[u.hero].signature.range;
  return [min, max + careerBonus(u.career).reach];
}
export function targetLegal(b: BattleCore, u: Unit, target: Unit, mode: Mode): boolean {
  if (!alive(target) || !actionUsable(u, mode)) return false;
  const healing = isAid(u,mode);
  const [min, max] = rangeFor(u, mode), d = distance(u, target);
  if (d < min || d > max || !lineClear(b, u, target)) return false;
  if (healing) return target.side !== 'enemy';
  return u.side === 'enemy' ? target.side !== 'enemy' : target.side === 'enemy';
}

export function actionUsable(u: Unit, mode: Mode): boolean {
  if (!alive(u)) return false;
  if (mode !== 'attack') {
    const ability = abilityFor(u,mode);
    if (!ability || (mode === 'art' ? artUses(u) : u.skills) <= 0) return false;
    if (ability.kind === 'heal') return true;
  }
  return u.durability >= equipmentCost(u,mode) && (u.magic || u.disarm <= 0);
}

function pairNear(b: BattleCore, u: Unit, pair: [HeroId, HeroId], bond: string): boolean {
  if (!u.hero || !b.support.some(x => x.split(':')[0] === bond) || !pair.includes(u.hero)) return false;
  const partner = b.units.find(p => p.hero === pair.find(id => id !== u.hero) && alive(p));
  return !!partner && distance(u, partner) <= 2;
}
const drills = Object.keys(fieldStories) as (keyof typeof fieldStories)[];
export function supportFor(b: BattleCore, u: Unit) {
  const hz = pairNear(b, u, ['harry', 'zhao'], 'harry-zhao'), nb = pairNear(b, u, ['natasha', 'brun'], 'natasha-brun');
  const retreat = b.support.includes('harry-zhao:guard'), signal = b.support.includes('natasha-brun:signal');
  const advanced = (hz && b.support.includes('harry-zhao:B')) || (nb && b.support.includes('natasha-brun:B'));
  const drill = drills.find(mission=>pairNear(b,u,fieldStories[mission].pair,'drill-'+mission));
  const practice = drill && b.support.find(s=>s.startsWith('drill-'+drill+':'));
  const bonus = b.partners && partnerNearby(b,u) ? partnerBonus(b.partners.tier) : {hit:0,defense:0};
  const vow = bonus.hit ? vowStatus(b) : undefined;
  if (vow?.ready) { bonus.hit += vow.hit; bonus.defense += vow.defense; }
  return { hit: bonus.hit + (practice?.endsWith(':signal') ? 8 : 0) + (advanced ? 5 : 0) + (hz && !retreat ? 8 : 0) + (nb && signal ? 10 : 0), defense: bonus.defense + (practice?.endsWith(':shelter') ? 2 : 0) + (advanced ? 1 : 0) + (hz && retreat ? 2 : 0) + (nb && !signal ? 2 : 0) };
}
export const attackSpeed = (u: Unit) => Math.max(0, u.speed - Math.max(0, u.weight - Math.floor((u.strength ?? u.power) / 5)));
export const terrainBonus = (b: BattleCore, u: Point) => terrainAt(b.mission, u.x, u.y) === 'cover' ? { defense: 2, avoid: 10 } : { defense: 0, avoid: 0 };
export function skillPower(u: Unit, mode: Mode = 'skill') {
  const ability = abilityFor(u,mode);
  if (!ability) return 0;
  if (mode === 'art') return ability.bonus;
  return ability.bonus + (u.training === 'attack' && ability.kind === 'damage' ? 2 : u.training === 'guard' && ability.kind === 'heal' ? 4 : 0);
}
export function shieldPower(u: Unit, mode: Mode = 'skill') {
  const ability = abilityFor(u,mode);
  if (mode === 'art') return ability?.shield ?? 0;
  return (ability?.effect === 'shield' ? 4 : 0) + (u.training === 'guard' && ability?.kind === 'heal' ? 4 : 0);
}
export function skillSummary(unit: Unit) {
  if (!unit.hero) return '';
  const {kind,effect,tactic} = HEROES[unit.hero].signature;
  const [min,max] = rangeFor(unit,'skill');
  const effects = {
    root:'定身一轮', disarm:'缴械一轮，术师免疫', burn:'行动后灼烧3点',
    break:'破甲4点', shield:'',
  };
  return [
    (min===max ? min : min+'–'+max)+'格',
    kind==='heal' ? '恢复生命+'+skillPower(unit) : skillPower(unit) ? '威力+'+skillPower(unit) : '普通威力',
    shieldPower(unit) ? '护盾+'+shieldPower(unit) : '',
    unit.hero==='zhao' ? '命中+10，忽略一半物防' : '',
    effect && effects[effect], tactic && TACTIC_TEXT[tactic], specialtyText(unit.hero),
  ].filter(Boolean).join(' · ');
}
function strikeStats(b: BattleCore, actor: Unit, target: Unit, mode: Mode) {
  const signature = abilityFor(actor,mode);
  const support = supportFor(b, actor), cover = terrainBonus(b, target), defense = supportFor(b, target).defense + cover.defense;
  const targetDefense = actor.magic ? target.res : Math.max(0, target.def - (target.armorBreak ? 4 : 0));
  const pierce = mode === 'skill' && actor.hero === 'zhao' ? Math.floor(targetDefense / 2) : 0;
  const hitBonus = actor.hero === 'zhao' && mode === 'skill' ? 10 : signature?.aim ?? 0;
  const elite = eliteStrike(b, actor, target);
  return {
    ...(elite ? { elite: elite.label } : {}),
    damage: Math.max(0, actor.power + skillPower(actor,mode) + specialtyPower(b,actor,target,mode) - targetDefense + pierce - defense + (elite?.damage ?? 0)),
    hit: Math.max(0, Math.min(100, actor.accuracy + actor.skill * 2 + actor.luck - (attackSpeed(target) * 2 + Math.floor(target.luck / 2)) - cover.avoid + support.hit + hitBonus + (elite?.hit ?? 0))),
    crit: Math.max(0, Math.min(100, actor.crit + Math.floor(actor.skill / 2) - target.luck)),
  };
}
export function areaChanges(b:BattleCore,target:Unit,tactic:Skill['tactic']) {
  if (tactic !== 'splash' && tactic !== 'pulse') return [];
  const healing = tactic === 'pulse';
  return b.units.filter(u=>alive(u) && distance(u,target) === 1 &&
    (healing ? u.side !== 'enemy' && u.hp < u.maxHp : u.side === 'enemy')).map(unit=>{
    const absorbed = healing ? 0 : Math.min(unit.shield,4);
    const amount = healing ? Math.min(5,unit.maxHp-unit.hp) : Math.min(unit.hp,4-absorbed);
    return {unit,amount,hp:unit.hp+(healing ? amount : -amount),shield:unit.shield-absorbed};
  });
}

// A full-health target can still receive a shield, be cleansed or anchor a group heal.
export function effectiveAid(b: BattleCore, actor: Unit, target: Unit, mode: Mode = 'skill'): boolean {
  const skill = abilityFor(actor,mode);
  if (skill?.kind !== 'heal') return false;
  if (target.hp < target.maxHp || shieldPower(actor,mode) > target.shield) return true;
  if (skill.tactic === 'cleanse') return !!(target.burn || target.root || target.disarm || target.armorBreak);
  return skill.tactic === 'pulse' && areaChanges(b, target, skill.tactic).length > 0;
}

function resolveTactic(b: BattleCore, actor: Unit, target: Unit, tactic: NonNullable<Skill['tactic']>, lostHp: number, mode: Mode) {
  if (tactic === 'splash' || tactic === 'pulse') {
    const healing = tactic === 'pulse';
    for (const {unit,amount,hp,shield} of areaChanges(b,target,tactic)) {
      unit.hp = hp;
      unit.shield = shield;
      log(b, `${unit.name}${healing ? '受援恢复' : '受波及损失'}${amount}生命。`, healing ? 'heal':'attack',
        { unit:actor.id, target:unit.id, amount, visual:{kind:healing ? 'heal':'damage',mode,actor:actor.id,target:unit.id,hp:unit.hp,shield:unit.shield} });
    }
    return;
  }
  if (tactic === 'cleanse') {
    target.burn = target.root = target.disarm = target.armorBreak = 0;
    log(b, target.name+'已清除负面状态。', 'success');
    return;
  }
  if (tactic === 'brace') actor.shield = Math.max(actor.shield,6);
  const healed = tactic === 'siphon' ? Math.min(8,lostHp,actor.maxHp-actor.hp) : 0;
  actor.hp += healed;
  log(b,actor.name + (tactic === 'brace' ? '架起6点护盾。' : `回收${healed}点生命。`), 'heal',
    { unit:actor.id,target:actor.id,amount:healed,visual:{kind:'heal',mode,actor:actor.id,target:actor.id,hp:actor.hp,shield:actor.shield,effect:tactic === 'brace' ? 'shield' : undefined} });
}

export function forecast(b: BattleCore, actor: Unit, target: Unit, mode: Mode): CombatForecast {
  const signature = abilityFor(actor,mode);
  const bonus = specialtyPower(b,actor,target,mode);
  const conditional = actor.hero && mode === 'skill' ? specialtyText(actor.hero) : '';
  const extra = [
    conditional && ((bonus ? '已触发 · ' : '未触发 · ') + conditional),
    signature?.tactic && TACTIC_TEXT[signature.tactic],
  ].filter(Boolean).join('，');
  if (signature?.kind === 'heal') {
    const shield = shieldPower(actor,mode);
    const guard = !shield ? '' : target.shield > shield ? `保留原有${target.shield}点护盾` : `护盾${shield}`;
    return { damage: Math.min(skillPower(actor,mode) + bonus, target.maxHp - target.hp), hit: 100, crit: 0, hits: 1, counter: null, heal: true, effect: [guard, extra].filter(Boolean).join('，') || undefined, support: false };
  }
  const stats = strikeStats(b, actor, target, mode);
  const counter = targetLegal(b, target, actor, 'attack');
  return {
    ...stats, hits: mode === 'attack' && actor.durability >= 2 && attackSpeed(actor) - attackSpeed(target) >= 4 ? 2 : 1,
    counter: counter ? { ...strikeStats(b, target, actor, 'attack'), hits: mode === 'attack' && target.durability >= 2 && attackSpeed(target) - attackSpeed(actor) >= 4 ? 2 : 1 } : null,
    effect: [signature?.effect === 'disarm' ? (target.magic ? '术师不受缴械影响' : '命中后取消物理反击；缴械至目标下次行动结束') : signature?.effect === 'root' ? '定身至目标下次行动结束，仍可原地攻击' : signature?.effect === 'burn' ? '目标下次行动后灼烧3' : signature?.effect === 'break' ? (actor.hero === 'zhao' && mode === 'skill' ? '本击忽略一半物防；' : '') + '命中后物防−4至目标下次行动结束' : '', extra].filter(Boolean).join('，') || undefined,
    heal: false, support: supportFor(b, actor).hit > 0,
  };
}

export function log(b: BattleCore, text: string, kind: 'info' | 'attack' | 'heal' | 'danger' | 'success' = 'info', extra: Pick<BattleLog, 'unit' | 'target' | 'amount' | 'visual'> = {}) {
  b.serial++;
  b.logs.push({ id: b.serial, text, kind, ...extra });
  b.logs = b.logs.slice(-100);
}
export function coreOf(b: Battle): BattleCore {
  const { past, rewinds, ...core } = b;
  void past; void rewinds;
  return clone(core);
}
function checkpoint(b: Battle, label: string) {
  b.past.push({ label, core: coreOf(b) });
  b.past = b.past.slice(-48);
}
function random(b: BattleCore): number {
  b.seed = (Math.imul(b.seed, 1664525) + 1013904223) >>> 0;
  return b.seed / 4294967296 * 100;
}

function strike(b: BattleCore, actor: Unit, target: Unit, mode: Mode): boolean {
  if (actor.hp <= 0 || target.hp <= 0) return false;
  const ability = abilityFor(actor,mode);
  const cost = equipmentCost(actor,mode);
  if (actor.durability < cost || (!actor.magic && actor.disarm > 0)) return false;
  const prediction = strikeStats(b, actor, target, mode);
  const modifier = prediction.elite ? '【' + prediction.elite + '】' : '';
  actor.durability -= cost;
  if (random(b) >= prediction.hit) {
    log(b, modifier + `${actor.name}的${ability?.name ?? actor.weapon}未命中${target.name}。`, 'attack', { unit: actor.id, target: target.id, amount: 0, visual: { kind: 'strike', actor: actor.id, target: target.id, mode, hit: false, hp: target.hp, shield: target.shield } });
    return false;
  }
  const critical = random(b) < prediction.crit;
  const raw = prediction.damage * (critical ? 3 : 1), absorbed = Math.min(raw, target.shield);
  target.shield -= absorbed;
  const damage = Math.min(target.hp, raw - absorbed);
  target.hp -= damage;
  if (actor.side === 'ally') actor.xp += target.hp <= 0 ? 20 : 8;
  const status = mode === 'art' ? hitStatus(ability?.effect,target) : '';
  log(b, modifier + `${actor.name}${mode === 'art' ? '施展'+ability?.name : ''} → ${target.name}：${critical ? '暴击！' : ''}${damage}伤害${absorbed ? `（护盾吸收${absorbed}）` : ''}${target.hp <= 0 ? '，目标撤退' : status ? '，'+status : ''}。`, 'attack', { unit: actor.id, target: target.id, amount: damage, visual: { kind: 'strike', actor: actor.id, target: target.id, mode, hit: true, critical, hp: target.hp, shield: target.shield, effect: ability?.effect } });
  return true;
}

function executeCombat(b: BattleCore, actor: Unit, target: Unit, mode: Mode) {
  const f = forecast(b, actor, target, mode);
  if (b.partners && !b.partners.cooperated && partnerNearby(b,actor)) {
    b.partners.cooperated = true;
    const names = b.partners.pair.map(id=>b.units.find(u=>u.id===id)!.name);
    log(b,names.join('与')+'并肩作战，胜利后记入共同战历。','success');
  }
  const signature = abilityFor(actor,mode);
  if (signature) {
    if (mode === 'art') actor.artUses = artUses(actor) - 1;
    else actor.skills--;
    b.skillCount++;
  }
  if (f.heal && signature) {
    const heal = f.damage, shield = shieldPower(actor,mode);
    target.hp += heal;
    if (shield) target.shield = Math.max(target.shield, shield);
    actor.xp += 8;
    log(b, `${actor.name}施展${signature.name}：${target.name}恢复${heal}生命${shield ? `，护盾${target.shield}点` : ''}。`, 'heal', { unit: actor.id, target: target.id, amount: heal, visual: { kind: 'heal', actor: actor.id, target: target.id, mode, hp: target.hp, shield: target.shield, effect: shield ? 'shield' : signature.effect } });
    if (signature.tactic) resolveTactic(b,actor,target,signature.tactic,0,mode);
  } else {
    b.attacks++;
    const hpBefore = target.hp;
    const hit = strike(b, actor, target, mode);
    if (hit && target.hp > 0 && signature?.effect) {
      if (signature.effect === 'disarm' && !target.magic) target.disarm = 1;
      if (signature.effect === 'root') target.root = 1;
      if (signature.effect === 'burn') target.burn = 1;
      if (signature.effect === 'break') target.armorBreak = 1;
    }
    if (hit && signature?.tactic) resolveTactic(b,actor,target,signature.tactic,hpBefore-target.hp,mode);
    // Control applies immediately, so a successful disarm cancels a physical counter.
    if (actor.hp > 0 && target.hp > 0 && targetLegal(b, target, actor, 'attack')) strike(b, target, actor, 'attack');
    if (f.hits === 2 && actor.hp > 0 && target.hp > 0) strike(b, actor, target, 'attack');
    if (f.counter?.hits === 2 && actor.hp > 0 && target.hp > 0 && targetLegal(b, target, actor, 'attack')) strike(b, target, actor, 'attack');
  }
  actor.acted = true;
  actor.start = null;
  if (b.tactics) {
    const pair = actor.hero && ['harry', 'zhao'].includes(actor.hero) ? 'harry-zhao' : 'natasha-brun';
    for(const m of drills){
      const drill='drill-'+m;
      if(pairNear(b,actor,fieldStories[m].pair,drill)&&!b.tactics.callbacks.includes(drill)){
        b.tactics.callbacks.push(drill);
        log(b,m==='foundry'?'赫敏举起木尺，诸葛亮依着刻痕点了点头。':m==='beacon'?'阿芦打出约定的信号，朔灯隔着雾回应。':'伊芙扬起披风，布伦希尔德应声回头。','success');
      }
    }
    if (pairNear(b,actor,pair==='harry-zhao'?['harry','zhao']:['natasha','brun'],pair) && !b.tactics.callbacks.includes(pair)) {
      b.tactics.callbacks.push(pair);
      log(b, pair === 'harry-zhao' ? b.tactics.choices[pair] === 1 ? '赵云：我守着退路。哈利，照约定接应彼此。' : '哈利：发出信号了！赵云：收到，一同进退。' : b.tactics.choices[pair] === 1 ? '娜塔莎：观察信号共享。布伦希尔德：我看见了，照你的标记行动。' : '布伦希尔德：我来掩护。娜塔莎：第二条路就在身后。', 'success');
    }
  }
}

export function heroUnit(id: HeroId, x: number, y: number, campaign: Campaign): Unit {
  const h = HEROES[id], g = campaign.roster[id], gains = levelGains(id, 1, g.level), bonus = careerBonus(g.career);
  const hp = h.stats.hp + g.guard * 4 + gains.hp + (campaign.ward ? 2 : 0) + bonus.hp;
  const maxDurability = h.magic ? 14 : 35, training = campaign.taught.includes(id) ? g.focus : undefined;
  const baseStrength: Partial<Record<HeroId, number>> = { lan: 14, harry: 5, zhao: 18, natasha: 12, nezha: 20, brun: 18, liang: 9, hermione: 7, eve: 12 };
  const strength = (baseStrength[id] ?? (h.magic ? 7 : Math.round(h.stats.power * .85))) + gains.strength;
  const maxSkills = h.signature.uses + (training === 'guard' && h.signature.kind === 'damage' ? 1 : 0) + bonus.uses;
  return {
    id, hero: id, portrait: id, name: id === 'lan' ? campaign.name : h.name, side: 'ally', role: g.career ? CAREERS[g.career].name : h.role, x, y,
    career: g.career, hp, maxHp: hp, power: h.stats.power + g.attack * 2 + gains.power, skill: h.stats.skill + gains.skill, speed: h.stats.speed + gains.speed + bonus.speed,
    luck: h.stats.luck + gains.luck, def: h.stats.def + g.guard + gains.def + bonus.def, res: h.stats.res + g.guard + gains.res + bonus.res, move: h.stats.move + bonus.move,
    magic: h.magic, range: [...h.range], weapon: h.weapon, weight: h.weight, accuracy: h.accuracy + bonus.accuracy, crit: h.crit + bonus.crit,
    durability: maxDurability, maxDurability, skills: maxSkills, maxSkills, strength, training,
    potions: prepared(campaign).includes('medicine') ? 3 : 2, moved: false, acted: false, start: null, escaped: false, shield: prepared(campaign).includes('barrier') ? 4 : 0,
    disarm: 0, root: 0, burn: 0, xp: 0, ai: 'hunt',
  };
}
export function enemyUnit(id: string, type: 'bandit' | 'archer' | 'mage', x: number, y: number, difficulty: 'story' | 'standard', boss = false): Unit {
  const hp = (boss ? 34 : type === 'mage' ? 21 : 25) - (difficulty === 'story' ? 5 : 0);
  return { id, portrait: type, name: boss ? '归零会执事' : type === 'bandit' ? '截路者' : type === 'archer' ? '游弓手' : '灰袍术师', side: 'enemy', role: type === 'mage' ? '术师' : type === 'archer' ? '弓手' : '游击兵', x, y,
    hp, maxHp: hp, power: (boss ? 17 : type === 'mage' ? 15 : 16) - (difficulty === 'story' ? 3 : 0), skill: boss ? 12 : 9,
    speed: type === 'archer' ? 9 : 7, luck: 3, def: type === 'mage' ? 4 : 8, res: type === 'mage' ? 10 : 4, move: 3,
    magic: type === 'mage', range: type === 'bandit' ? [1, 1] : [2, 3], weapon: type === 'mage' ? '灰烬术式' : type === 'archer' ? '短弓' : '弯刀', weight: 4, accuracy: boss ? 85 : 78, crit: 0,
    durability: 40, maxDurability: 40, skills: 0, maxSkills: 0, potions: 0, moved: false, acted: false, start: null,
    escaped: false, shield: 0, disarm: 0, root: 0, burn: 0, xp: 0, ai: boss ? 'guard' : type === 'archer' ? 'sabotage' : 'hunt',
  };
}
function wagonUnit(id: string, x: number, y: number): Unit {
  return { ...enemyUnit(id, 'bandit', x, y, 'standard'), portrait: 'wagon', side: 'neutral', role: '护送目标', name: id === 'wagon1' ? '北境难民车' : '伤员车', hp: 32, maxHp: 32, power: 0, def: 10, res: 10, move: 1, range: [0, 0], accuracy: 0, weapon: '无', durability: 0 };
}
export function createBattle(c: Campaign, mission: MissionId): Battle {
  const finale = mission === 'testimony' || mission === 'warrant';
  const expedition = isExpedition(mission) ? c.expedition : undefined;
  if (isExpedition(mission) && (!expedition || expedition.mission !== mission || expedition.party.length !== 6)) throw new Error('远征队尚未完成部署');
  const pos = expedition ? [[2,4],[2,2],[1,6],[3,3],[2,7],[3,5]] : finale ? [[4,4], [3,3], [6,4], [4,6], [6,6], [3,5]] : mission === 'training' ? [[2, 4], [2, 6], [3, 3], [2, 2]] : [[2, 4], [2, 6], [3, 3], [3, 6], [1, 3], [2, 5]];
  const ids = expedition ? expedition.party : mission === 'training' ? HERO_IDS.slice(0, 4) : c.lineup ?? HERO_IDS;
  const units = ids.map((id, i) => heroUnit(id, pos[i][0], pos[i][1], c));
  if (mission === 'training') {
    units.push(enemyUnit('e1', 'bandit', 7, 4, c.difficulty), enemyUnit('e2', 'archer', 9, 6, c.difficulty), enemyUnit('e3', 'mage', 10, 2, c.difficulty));
    const guard = units.find(u => u.id === 'e1')!; guard.name = '持盾演习兵'; guard.def = 14; guard.res = 12; guard.speed = 10;
  } else if (mission === 'beacon') {
    const keeper = enemyUnit('fogmaster', 'mage', 11, 4, c.difficulty, true);
    keeper.name = '雾港守塔人';
    keeper.role = '灯塔守卫';
    units.push(
      enemyUnit('beacon-north', 'archer', 10, 2, c.difficulty),
      enemyUnit('beacon-south', 'mage', 10, 8, c.difficulty),
      { ...enemyUnit('jetty', 'bandit', 8, 5, c.difficulty), name: '绞盘看守', shield: 8 },
      { ...enemyUnit('lookout', 'bandit', 8, 2, c.difficulty), name: '北桥哨兵', shield: 8 },
      { ...enemyUnit('dockhand', 'bandit', 8, 8, c.difficulty), name: '南桥哨兵', shield: 8 },
      keeper,
    );
  } else if (expedition) {
    const posts = mission==='foundry' ? [[5,3],[8,7],[9,2],[11,7],[12,5]] : [[6,4],[8,6],[9,3],[11,6],[11,2]];
    for (const [i,type] of (['bandit','archer','mage','bandit','mage'] as const).entries()) {
      const node = mission==='foundry' && (i===2||i===3) ? (i===2?'north':'south') : null;
      const foe=enemyUnit(node?'keeper-'+node:'post'+i,type,posts[i][0],posts[i][1],c.difficulty);
      if(node){foe.name=node==='north'?'北闸守卫':'南闸守卫';foe.move=0;foe.shield=6;foe.role='执钥人';}
      units.push(foe);
    }
    if(mission==='kiln'){
      const boss=enemyUnit('overseer','bandit',12,4,c.difficulty,true);
      boss.name='截流监工'; boss.role='阀站守卫'; boss.shield=8; units.push(boss);
    }
  } else if (finale) {
    units.push(enemyUnit('gate1', 'bandit', 9, 3, c.difficulty), enemyUnit('gate2', 'archer', 11, 6, c.difficulty), enemyUnit('gate3', 'mage', 10, 5, c.difficulty));
    if (mission === 'testimony') {
      const witness = wagonUnit('witness', 5, 5);
      witness.name = '伊芙的证人车'; witness.role = '听证保护目标';
      witness.shield = (c.bridgeRecord?.rescued === 2 ? 8 : 0) + (prepared(c).includes('barrier') ? 4 : 0);
      units.push(witness, enemyUnit('flank', 'bandit', 2, 7, c.difficulty));
    } else {
      const courier = enemyUnit('courier', 'archer', 12, 4, c.difficulty, true);
      courier.move = 0; courier.name = '持令信使'; courier.role = '截令目标'; courier.shield = c.bridgeRecord?.device ? 0 : 10;
      units.push(courier, enemyUnit('escort', 'bandit', 10, 3, c.difficulty));
    }
  } else {
    units.push(wagonUnit('wagon1', 4, 4), wagonUnit('wagon2', 3, 5));
    if (prepared(c).includes('barrier')) units.filter(u => u.side === 'neutral').forEach(u => { u.shield = 4; });
    units.push(enemyUnit('e1', 'bandit', 8, 4, c.difficulty), enemyUnit('e2', 'bandit', 9, 5, c.difficulty), enemyUnit('e3', 'archer', 10, 6, c.difficulty), enemyUnit('e4', 'mage', 10, 3, c.difficulty), enemyUnit('e5', 'mage', 12, 4, c.difficulty, true));
  }
  const b: Battle = { mission, turn: 1, phase: 'player', cursor: 0, status: 'playing', reason: '', units, seed: mission === 'training' ? 829417 : 651234,
    device: false, cache: false, reinforcements: false, attacks: 0, skillCount: 0, logs: [], serial: 0,
    support: c.bonds.map(id => c.choices[id] === 1 ? id === 'harry-zhao' ? `${id}:guard` : id === 'natasha-brun' ? `${id}:signal` : id : id), difficulty: c.difficulty, past: [], rewinds: 3,
    tactics: { choices: { ...c.choices }, preparations: prepared(c), pulseTurn: 3 + (prepared(c).includes('scout') ? 2 : 0), reinforcementTurn: 5 + (prepared(c).includes('scout') ? 1 : 0), warned: false, callbacks: [] } };
  const retry = c.stage==='battle' && c.battle?.mission===mission;
  if (c.difficulty==='standard' && mission!=='training' && mission!=='testimony' && (!retry || c.battle?.elites)) b.elites=true;
  if (b.elites && mission==='warrant') units.find(u=>u.id==='escort')!.name='信使护卫';
  if (c.pair && mission !== 'training' && c.pair.every(id=>ids.includes(id))) {
    b.partners={pair:[...c.pair],tier:partnership(c,c.pair).tier,cooperated:false};
    const vow = storyChoice(c,c.pair);
    if (vow !== undefined) b.partners.vow = vow;
  }
  if(expedition?.drills) for(const [id,choice] of Object.entries(expedition.drills)) b.support.push('drill-'+id+':'+choice);
  if(expedition) b.field={corps:expedition.corps,charges:2,opened:[],held:0,priority:expedition.priority};
  if (b.field && b.difficulty === 'standard' && (!retry || c.battle?.field?.staged)) {
    b.field.staged = true;
    if (mission === 'kiln') {
      const cart = wagonUnit('heater', 1, 4);
      cart.name = '暖炉车';
      cart.role = '供暖护送目标';
      if (prepared(c).includes('barrier')) cart.shield = 4;
      units.push(cart);
    }
  }
  if ((finale || expedition) && c.advancedBond) b.support.push(c.advancedBond + ':B');
  log(b, finale || expedition ? missionBriefing(b).objective : mission === 'training' ? '演习开始。选中伙伴，移动到蓝色格，再选择攻击或战技。' : '账册由澜携带。车队需要3格内有伙伴照应，才会在回合末前进。');
  if (b.field?.staged) {
    const orders = mission === 'foundry'
      ? '第一道闸复位会引来巡兵。最后开闸的人需把水压表送回西岸 B5。'
      : mission === 'kiln'
        ? '暖炉车在 B5。每轮可派一位相邻伙伴护送，前进最多 3 格。车到阀旁才可完成供暖，损毁则失败。'
        : '双灯点亮后，绞盘 J6 和灯塔 M6 各留一人守过敌方阶段。接应完成前必须保住至少两名伙伴。';
    log(b, orders);
  }
  if (mission === 'bridge') log(b, `机关预警：第${pulseTurn(b)}回合起，桥面每回合受到5伤害。接近桥东会引起增援响应，抵达前会预告。`, 'danger');
  return b;
}

export function rescuedCount(b: BattleCore) { return b.units.filter(u => u.side === 'neutral' && u.escaped).length; }
export const convoyMarchAvailable = (b: BattleCore) => b.mission === 'bridge' && b.status === 'playing' && b.phase === 'player'
  && !b.units.some(u => u.side === 'enemy' && alive(u)) && b.units.some(u => u.side === 'neutral' && alive(u));
export function missionLimit(b: BattleCore) { return MISSION_INFO[b.mission].limit + (b.difficulty === 'story' && b.mission !== 'testimony' ? 4 : 0); }
export const pulseTurn = (b: BattleCore) => b.tactics?.pulseTurn ?? 7;
export const reinforcementTurn = (b: BattleCore) => b.tactics?.reinforcementTurn ?? 5;
function warnBridgeEvents(b: BattleCore) {
  if (b.mission !== 'bridge' || b.reinforcements) return;
  if (b.tactics && !b.tactics.warned && b.units.some(u => u.side !== 'enemy' && alive(u) && u.x >= 6)) b.tactics.reinforcementTurn = Math.min(b.tactics.reinforcementTurn, b.turn + 1 + (b.tactics.preparations.includes('scout') ? 1 : 0));
  if (b.tactics && !b.tactics.warned && b.turn >= reinforcementTurn(b) - (b.tactics.preparations.includes('scout') ? 2 : 1)) {
    b.tactics.warned = true;
    log(b, `侦察预警：第${reinforcementTurn(b)}回合，东侧N2与L9附近将有两名增援抵达；抵达后下一敌方阶段行动。`, 'danger');
  } else if (!b.tactics && b.turn === 4) log(b, '侦察预警：第5回合，东侧上下方将有两名增援抵达。', 'danger');
}
function checkOutcome(b: BattleCore) {
  if (b.status !== 'playing') return;
  if (!b.units.some(u => u.id === 'lan' && u.hp > 0)) { b.status = 'lost'; b.reason = b.field ? '队长负伤，远征队被迫撤回。可回溯或重新挑战。' : '队长倒下，账册失去保护。可以回溯到先前行动。'; return; }
  if (!b.units.some(u => u.side === 'ally' && alive(u))) { b.status = 'lost'; b.reason = '所有伙伴均已撤退。'; return; }
  if (b.field) {
    const f=b.field;
    if (b.mission === 'beacon' && f.staged && !f.held && b.units.filter((u) => u.side === 'ally' && alive(u)).length < 2) {
      b.status = 'lost'; b.reason = '只剩一人，无法同时照应绞盘与灯塔。可回溯救下伙伴。'; return;
    }
    if (b.mission === 'beacon' && f.opened.includes('signal')) {
      b.status = 'won';
      b.reason = b.cache ? '两盏引灯划出航道。最后一艘船靠岸，礁石边的小艇也回来了。' : '归航信号穿过雾墙，船队沿着两盏引灯驶进盐湾港。';
    }
    if (b.mission === 'foundry' && f.carrier) {
      const carrier = b.units.find((u) => u.id === f.carrier)!;
      if (!alive(carrier)) {
        const next = b.units.filter((u) => u.side === 'ally' && alive(u)).sort((a, c) => distance(carrier, a) - distance(carrier, c))[0];
        f.carrier = next.id;
        log(b, carrier.name + '撤退，' + next.name + '接过水压表。请送回西岸 B5。', 'danger');
      }
    }
    if (b.mission === 'foundry' && (f.staged ? f.opened.includes('gauge') : f.opened.length === 2)) {
      b.status = 'won'; b.reason = '双闸复位，盐湾工坊的积水退下了。';
    }
    if (b.mission === 'kiln' && f.staged && !heaterCart(b)?.hp) {
      b.status = 'lost'; b.reason = '暖炉车损毁，余热不足以送到对岸。可回溯到护送前。'; return;
    }
    if(b.mission==='kiln' && (!f.staged || cartDelivered(b)) && f.opened.length && (f.priority==='ward' ? f.held>=2 : !b.units.some(u=>u.id==='overseer'&&alive(u)))) {
      b.status='won'; b.reason=f.priority==='ward'?'南阀稳压，两间病舍点起了炉火。':'北泵恢复供暖，守井人撤下了封锁。';
    }
    return;
  }
  if (b.mission === 'testimony') {
    if (!b.units.some(u => u.id === 'witness' && alive(u))) { b.status = 'lost'; b.reason = '证人车失守，听证中断。'; }
    else if (b.reinforcements && !b.units.some(u => u.side === 'enemy' && alive(u))) { b.status = 'won'; b.reason = '东门袭击者已全部撤退。伊芙读完了证词。'; }
    return;
  }
  if (b.mission === 'warrant' && !b.units.some(u => u.id === 'courier' && alive(u))) {
    b.status = 'won'; b.reason = '信使交出了密令，粮仓的封条可以撤下了。'; return;
  }
  if (b.mission === 'training' && !b.units.some(u => u.side === 'enemy' && alive(u))) {
    b.status = 'won'; b.reason = '混编演习完成。真正的配合，始于彼此了解。';
    log(b, '演习胜利！返回学宫安排教学与休整。', 'success');
  }
  if (b.mission === 'bridge' && !b.units.some(u => u.side === 'neutral' && u.hp > 0)) { b.status = 'lost'; b.reason = '两辆难民车都被摧毁，护送失败。'; }
}

export function wagonAdvance(b: BattleCore, wagon: Unit, steps: number) {
  let endX = wagon.x;
  for (let i = 1; i <= steps; i++) {
    const next = { x: wagon.x + i, y: wagon.y };
    if (next.x >= COLS || !passable(b, next)) break;
    const occupant = at(b, next);
    if (occupant?.side === 'enemy' || occupant?.side === 'neutral') break;
    // Passing an ally on the exit is safe: the wagon leaves the board instead
    // of occupying its tile. Do not make players clear both eastern exit cells.
    if (next.x >= 12) { endX = next.x; break; }
    if (!occupant) endX = next.x;
  }
  return endX - wagon.x;
}
export function wagonStatus(b:BattleCore,wagon:Unit) {
  if (wagon.id === 'heater') return cartProgress(b);
  if(wagon.escaped)return '已抵达';
  if(!alive(wagon))return '损毁';
  if(b.units.some(u => u.side==='enemy' && alive(u) && distance(u,wagon)<=2))return '附近有敌';
  if(!b.units.some(u => u.side==='ally' && alive(u) && distance(u,wagon)<=3))return '等待接应';
  return wagonAdvance(b,wagon,1)>0 ? '可前进' : '前路受阻';
}
function advanceWagon(b:BattleCore,wagon:Unit,steps:number) {
  const from = { x: wagon.x, y: wagon.y };
  const moved = wagonAdvance(b,wagon,steps);
  wagon.x += moved;
  const visual = { kind: 'move' as const, actor: wagon.id, from, to: { x: wagon.x, y: wagon.y } };
  if (wagon.x >= 12) { wagon.escaped = true; log(b, `${wagon.name}安全抵达东岸。`, 'success', { visual }); }
  else if (moved > 0) log(b, `${wagon.name}向东前进${moved}格。`, 'info', { visual });
  else log(b, `${wagon.name}前方受阻，请为道路留出空位。`, 'danger');
}

function harborAid(b: BattleCore, source: 'north' | 'south' | 'ward') {
  const shield = source === 'north';
  const origin = shield ? '北灯' : source === 'south' ? '南灯' : '病舍';
  for (const ally of b.units) {
    if (ally.side !== 'ally' || !alive(ally)) continue;
    const amount = shield ? 6 - ally.shield : Math.min(ally.maxHp - ally.hp, source === 'ward' ? 3 : 8);
    if (amount <= 0) continue;
    if (shield) ally.shield += amount;
    else ally.hp += amount;
    log(b, origin + '接应，' + ally.name + (shield ? '的护盾补至6。' : '恢复' + amount + '生命。'), shield ? 'success' : 'heal', {
      target: ally.id, amount,
      visual: { kind: 'heal', actor: ally.id, target: ally.id, hp: ally.hp, shield: ally.shield, effect: shield ? 'shield' : undefined },
    });
  }
}

function operateHarbor(b: BattleCore, actor: Unit, node: FieldNode) {
  const first = firstLight(b);
  let message: string;
  if (node.id === 'rescue') {
    b.cache = true;
    message = '扳动绞盘，把礁石边的小艇拉回码头。战后补给 +2。';
  } else if (node.id === 'signal') {
    message = '发出归航信号。雾里响起了回笛。';
  } else {
    message = '点亮' + node.name + '，' + (node.id === 'north' ? '北' : '南') + '桥不再受潮水影响。';
    if (!first) message += node.id === 'north' ? '全队护盾补至至少6。' : '全队恢复8生命。';
  }
  b.field!.opened.push(node.id);
  log(b, actor.name + message, 'success', { visual: { kind: 'interact', actor: actor.id, interaction: 'valve', to: node } });
  if (!first && (node.id === 'north' || node.id === 'south')) harborAid(b, node.id);
}

function resolveHarborTide(b: BattleCore) {
  const rows = beaconTideRows(b);
  for (const u of b.units) {
    if (!alive(u) || !rows.includes(u.y) || terrainAt(b.mission, u.x, u.y) !== 'bridge') continue;
    const power = u.side === 'ally' && b.field?.priority === 'pump' ? 2 : 5;
    const absorbed = Math.min(power, u.shield), damage = Math.min(power - absorbed, u.hp);
    u.shield -= absorbed;
    u.hp -= damage;
    const protection = absorbed ? '，护盾吸收' + absorbed : '';
    log(b, '潮水漫过桥面，' + u.name + '受到' + damage + '伤害' + protection + '。', 'danger', {
      target: u.id, amount: damage, visual: { kind: 'damage', target: u.id, hp: u.hp, shield: u.shield },
    });
  }
  checkOutcome(b);
  if (b.status === 'playing' && b.field?.priority === 'ward') harborAid(b, 'ward');
}

function expeditionPatrol(b: BattleCore) {
  if (b.reinforcements || !b.field || (b.mission !== 'beacon' && b.mission !== 'foundry')) return;
  const port = b.mission === 'beacon';
  if (b.turn < 4 && !(b.field.staged && (port ? bothLights(b) : b.field.opened.length))) return;
  const entrances = port
    ? [{ x: 13, y: 3 }, { x: 13, y: 7 }, { x: 12, y: 3 }, { x: 12, y: 7 }, { x: 13, y: 4 }, { x: 13, y: 6 }]
    : b.field.staged
      ? [{ x: 8, y: 3 }, { x: 8, y: 7 }, { x: 8, y: 4 }, { x: 8, y: 6 }, { x: 9, y: 3 }, { x: 9, y: 7 }]
      : [{ x: 13, y: 3 }, { x: 13, y: 6 }, { x: 12, y: 3 }, { x: 12, y: 6 }];
  let count = 0;
  for (const [i, type] of (['bandit','archer'] as const).entries()) {
    const p = entrances.find(n => !at(b, n));
    if (!p) break;
    b.units.push(enemyUnit(port ? 'beacon-east-' + (i + 1) : 'patrol' + i, type, p.x, p.y, b.difficulty));
    count++;
  }
  b.reinforcements = true;
  log(b, count ? '东岸来了' + count + '名巡兵，将在下一敌方阶段行动。' : '东岸入口已被封住，巡兵未能登岸。', count ? 'danger' : 'success');
}

function finishEnemyPhase(b: BattleCore) {
  if (b.mission === 'beacon') {
    resolveHarborTide(b);
    if (b.status !== 'playing') return;
    const relay = relayPosts(b);
    if (relay.length && b.field) {
      const empty = relay.filter((n) => !staffed(b, n));
      if (!empty.length) {
        b.field.held = 1;
        log(b, '两岸灯号相接。现在可在 M6 灯塔一格内发出归航信号。', 'success');
      } else {
        log(b, empty.map((n) => n.name).join('、') + '缺人。请在 J6 和 M6 各自一格内同时守过敌方阶段。', 'danger');
      }
    }
    if (b.turn === rescueDeadline && !b.cache) log(b, '断缆漂出了港口，绞盘已经够不到了。仍可继续引航。', 'danger');
    if (b.turn >= missionLimit(b)) {
      b.status = 'lost';
      b.reason = '浓雾封住了港口，船队没能及时等到归航信号。';
      return;
    }
  }
  if (b.mission === 'bridge') {
    for (const w of b.units.filter(u => u.side === 'neutral' && alive(u))) {
      const status=wagonStatus(b,w);
      if(status==='可前进' || status==='前路受阻') advanceWagon(b,w,1);
      else log(b, `${w.name}${status==='附近有敌' ? '附近有敌人，暂时停下' : '等待3格内的伙伴接应'}。`, 'danger');
    }
  }
  if(b.mission==='kiln' && b.field?.priority==='ward' && b.field.held<2 && b.field.opened.includes('south')){
    const occupied = staffed(b, fieldNodes(b)[0]);
    b.field.held = occupied ? Math.min(2, b.field.held + 1) : 0;
    log(b,occupied?`南阀稳压，连续值守${b.field.held}/2轮。`:'南阀无人接班，需重新连续值守两轮。',occupied?'success':'danger');
    checkOutcome(b); if(b.status!=='playing') return;
  }
  if (b.mission === 'testimony' && b.turn >= missionLimit(b)) {
    b.status = 'won'; b.reason = '第四遍钟声响起。伊芙在证词下面签下自己的名字。'; return;
  }
  b.turn++;
  if (b.turn > missionLimit(b)) { b.status = 'lost'; b.reason = b.field ? '寒潮已经抵达，错过了最后的检修窗口。' : b.mission === 'warrant' ? '信使在东门换马离开，追查中断。' : b.mission === 'training' ? '演习时间结束。' : '粮道封锁，错过了撤离窗口。'; return; }
  if (b.mission === 'bridge' && !b.device && b.turn >= pulseTurn(b)) {
    for (const u of b.units.filter(u => alive(u) && terrainAt(b.mission, u.x, u.y) === 'bridge')) {
      const absorbed = Math.min(5, u.shield), damage = Math.min(5 - absorbed, u.hp); u.shield -= absorbed; u.hp -= damage;
      log(b, `调配器脉冲：${u.name}受到${damage}伤害${absorbed ? `，护盾吸收${absorbed}` : ''}。`, 'danger', { target: u.id, amount: damage, visual: { kind: 'damage', target: u.id, hp: u.hp, shield: u.shield } });
    }
  }
  if (b.mission === 'beacon' && b.turn === 3 && !b.reinforcements) {
    log(b, '雾里传来脚步声。下回合将有两名巡兵从东岸 N4、N8 附近登岸。', 'danger');
  }
  if (b.mission === 'beacon' && b.turn === rescueDeadline && !b.cache) {
    log(b, '绞盘上的缆绳快放尽了。要救小艇，请在本回合结束前赶到 J6。', 'danger');
  }
  expeditionPatrol(b);
  if (b.mission === 'testimony' && b.turn === 3 && !b.reinforcements) {
    const gates = [{ x: 12, y: 3 }, { x: 12, y: 6 }, { x: 13, y: 4 }, { x: 13, y: 5 }];
    for (const [index, type] of (['bandit', 'archer'] as const).entries()) {
      const point = gates.find(p => !at(b, p));
      if (point) b.units.push(enemyUnit('east' + index, type, point.x, point.y, b.difficulty));
    }
    b.reinforcements = true;
    log(b, '东门开启。仍站在入口的伙伴封住了自己的落点。', 'danger');
    checkOutcome(b);
  }
  warnBridgeEvents(b);
  if (b.mission === 'bridge' && b.turn >= reinforcementTurn(b) && !b.reinforcements) {
    for (const [i, y] of [1, 8].entries()) {
      const spawn = [{ x: 13, y }, { x: 12, y }, { x: 11, y }, { x: 13, y: y + (y === 1 ? 1 : -1) }].find(p => passable(b, p) && !at(b, p));
      if (spawn) b.units.push(enemyUnit(`r${i}`, i ? 'archer' : 'bandit', spawn.x, spawn.y, b.difficulty));
    }
    b.reinforcements = true;
    log(b, '敌方增援已经抵达；将在下一敌方阶段行动。', 'danger');
  }
  if (b.mission === 'bridge' && b.turn === pulseTurn(b) - 1 && !b.device) log(b, '调配器即将脉冲：下回合起，桥面单位每回合受到5伤害，护盾可吸收。', 'danger');
  for (const u of b.units) if (u.side === 'ally') { u.moved = false; u.acted = false; u.start = null; delete u.turnDistance; }
  b.phase = 'player'; b.cursor = 0;
  log(b, `第${b.turn}回合 · 我方阶段。`);
  checkOutcome(b);
}

export function enemyPlan(b: BattleCore, actor: Unit) {
  const targets = b.units.filter(u => u.side !== 'enemy' && alive(u));
  const closest = Math.min(...targets.map(t => distance(actor, t)));
  const order = enemyOrder(b, actor, distance);
  const canMove = actor.move > 0 && !actor.root && (actor.ai !== 'guard' || closest <= 5 || !!order.rally);
  const reachable = canMove ? movement(b, actor) : new Map([[key(actor), 0]]);
  let best: { p: Point; target: Unit; score: number; attack: CombatForecast } | null = null;
  const rally = order.rally ?? targets.find(target => distance(actor, target) === closest);
  let points = postPositions(order, Array.from(reachable.keys(), k => {
    const [x, y] = k.split(',').map(Number);
    return { x, y };
  }), distance);
  if (b.mission === 'beacon') {
    const tide = beaconTideRows(b);
    const dry = points.filter((p) => !tide.includes(p.y) || terrainAt(b.mission, p.x, p.y) !== 'bridge');
    if (dry.length) points = dry;
  }
  let destination = points[0] ?? { x: actor.x, y: actor.y };
  for (const p of points) {
    const temp = { ...actor, ...p };
    if (rally && distance(p, rally) < distance(destination, rally)) destination = p;
    for (const target of targets) {
      if (!targetLegal(b, temp, target, 'attack')) continue;
      const f = forecast(b, temp, target, 'attack');
      const retaliation = (f.counter?.damage ?? 0) * (f.counter?.hits ?? 0) * (f.counter?.hit ?? 0) / 100;
      const score = f.damage * f.hits * f.hit / 100 + (target.hp + target.shield <= f.damage * f.hits ? 12 : 0)
        + (actor.ai === 'sabotage' && target.side === 'neutral' ? 8 : 0)
        - distance(actor, p) * 0.15 - retaliation * .6 - (retaliation >= actor.hp + actor.shield ? 18 : 0)
        + terrainBonus(b, p).defense + (order.priority?.(target, p) ?? 0);
      if (!best || score > best.score) best = { p, target, score, attack: f };
    }
  }
  if (best) destination = best.p;
  const moves = distance(actor, destination) > 0;
  const action = best ? `攻击${best.target.name}（${gridLabel(best.target)}）` : '';
  const reason = actor.disarm && !actor.magic ? '缴械中，' : !actor.durability ? '耐久耗尽，' : '';
  const intent = reason + (moves ? `移至${gridLabel(destination)}${action ? '，' + action : ''}`
    : action ? '原地' + action : actor.root ? '定身，留在原地' : '保持阵位');
  return { best, reachable, targets, canMove, order, destination, intent };
}
function enemyStep(b: BattleCore) {
  const enemies = b.units.filter(u => u.side === 'enemy');
  while (b.cursor < enemies.length && !alive(enemies[b.cursor])) b.cursor++;
  if (b.cursor >= enemies.length) { finishEnemyPhase(b); return; }
  const actor = enemies[b.cursor++], { best, targets, order, destination, intent } = enemyPlan(b, actor);
  if (!targets.length) return;
  const message = `${actor.name} · ${order.title}　${intent}。`;
  if (distance(actor, destination) > 0) {
    const from = { x: actor.x, y: actor.y };
    actor.x = destination.x; actor.y = destination.y;
    log(b, message, 'info', { unit: actor.id, visual: { kind: 'move', actor: actor.id, from, to: destination } });
  } else if (!best) log(b, message);
  if (best) executeCombat(b, actor, best.target, 'attack');
  if (actor.burn > 0 && actor.hp > 0) { actor.hp = Math.max(0, actor.hp - 3); log(b, `${actor.name}受到3点灼烧伤害。`, 'danger', { target: actor.id, amount: 3, visual: { kind: 'damage', target: actor.id, hp: actor.hp, effect: 'burn' } }); actor.burn--; }
  actor.disarm = Math.max(0, actor.disarm - 1); actor.root = Math.max(0, actor.root - 1); actor.armorBreak = Math.max(0, (actor.armorBreak ?? 0) - 1);
  checkOutcome(b);
}

function announceEliteChanges(before: BattleCore, after: BattleCore) {
  for (const change of eliteChanges(before,after)) log(after,change.text,change.danger?'danger':'info',{unit:change.unit});
}

export function battleReducer(current: Battle, action: BattleAction): Battle {
  if (action.type === 'REWIND') {
    if ((current.phase !== 'player' && current.status === 'playing') || current.rewinds <= 0 || !current.past[action.index]) return current;
    const chosen = current.past[action.index];
    const next = { ...clone(chosen.core), past: clone(current.past.slice(0, action.index)), rewinds: current.rewinds - 1 };
    log(next, `因果回溯：返回“${chosen.label}”之前。剩余${next.rewinds}次。`, 'info');
    return next;
  }
  if (current.status !== 'playing') return current;
  if (action.type === 'ENEMY_STEP') {
    if (current.phase !== 'enemy') return current;
    const next = clone(current); enemyStep(next); announceEliteChanges(current,next); return next;
  }
  if (current.phase !== 'player') return current;
  const b = clone(current);
  if (action.type === 'END_TURN') {
    checkpoint(b, `第${b.turn}回合 · 结束我方阶段`);
    b.phase = 'enemy'; b.cursor = 0;
    b.units.forEach(u => { u.start = null; });
    log(b, '敌方阶段。观察对手的推进与攻击。');
    return b;
  }
  if (action.type === 'ADVANCE_CONVOY') {
    if (!convoyMarchAvailable(current)) return current;
    const wagons = b.units.filter(u => u.side === 'neutral' && alive(u)).sort((a, c) => c.x - a.x);
    const before = wagons.map(w => ({ x: w.x, escaped: w.escaped }));
    checkpoint(b, '清场后的车队快速行军');
    for (const wagon of wagons) advanceWagon(b, wagon, COLS);
    if (wagons.every((w, i) => w.x === before[i].x && w.escaped === before[i].escaped)) return current;
    log(b, '道路已清空，车队快速行军完成。未消耗伙伴行动，也未推进回合。', 'success');
    warnBridgeEvents(b); checkOutcome(b);
    return b;
  }
  const actor = b.units.find(u => u.id === action.id);
  if (!actor || !available(b, actor)) return current;
  if (action.type === 'MOVE') {
    if (actor.moved || distance(actor, action) === 0 || !movement(b, actor).has(key(action))) return current;
    checkpoint(b, `${actor.name}移动`);
    // Other actions commit the move (clearing start), but its distance still powers a rush.
    actor.turnDistance = distance(actor, action);
    actor.start = { x: actor.x, y: actor.y }; actor.x = action.x; actor.y = action.y; actor.moved = true;
    log(b, `${actor.name}移动至${String.fromCharCode(65 + action.x)}${action.y + 1}。`, 'info', { unit: actor.id, visual: { kind: 'move', actor: actor.id, from: actor.start!, to: { x: action.x, y: action.y } } });
  } else if (action.type === 'CANCEL_MOVE') {
    if (!actor.start || at(b, actor.start)) return current;
    const from = { x: actor.x, y: actor.y };
    actor.x = actor.start.x; actor.y = actor.start.y; actor.start = null; actor.moved = false; delete actor.turnDistance;
    if (b.tactics?.warned && !b.reinforcements && !b.units.some(u => u.side !== 'enemy' && alive(u) && u.x >= 6)) {
      let firstMove = b.past.length - 1;
      while (firstMove > 0 && b.past[firstMove - 1].label.endsWith('移动')) firstMove--;
      const beforeMoves = b.past[firstMove]?.core.tactics;
      if (beforeMoves && !beforeMoves.warned) {
        b.tactics.reinforcementTurn = beforeMoves.reinforcementTurn; b.tactics.warned = false;
        log(b, `未确认的渡桥移动已撤销，增援响应恢复为第${reinforcementTurn(b)}回合。`);
      }
    }
    // A move may be cancelled while no consequential action has occurred; its history remains explicit.
    log(b, `${actor.name}撤销尚未确认的移动。`, 'info', { visual: { kind: 'move', actor: actor.id, from, to: { x: actor.x, y: actor.y } } });
  } else if (action.type === 'COMBAT') {
    const target = b.units.find(u => u.id === action.target);
    if (!target || !targetLegal(b, actor, target, action.mode)) return current;
    if (isAid(actor,action.mode) && !effectiveAid(b, actor, target, action.mode)) return current;
    checkpoint(b, `${actor.name}使用${abilityFor(actor,action.mode)?.name ?? actor.weapon}`);
    b.units.forEach(u => { u.start = null; });
    executeCombat(b, actor, target, action.mode);
  } else if (action.type === 'OPERATE') {
    const node=fieldNodes(b).find(n=>n.id===action.node);
    if (!b.field || !node || !operable(b,actor,node)) return current;
    checkpoint(b,actor.name+'操作'+node.name);
    if (node.id === 'heater') {
      const cart = heaterCart(b)!, to = cartDestination(b, actor)!;
      const from = { x: cart.x, y: cart.y };
      Object.assign(cart, to);
      b.field.pushed = b.turn;
      log(b, actor.name + '护送暖炉车至' + gridLabel(to) + (cartDelivered(b) ? '，已抵达供暖阀。' : '，下一轮可继续护送。'), 'success',
        { visual: { kind: 'move', actor: cart.id, from, to } });
    } else if (b.mission === 'beacon') {
      const before = relayPosts(b).length;
      operateHarbor(b, actor, node);
      if (!before && relayPosts(b).length) log(b, '双灯点亮。绞盘 J6 和灯塔 M6 各需一人在一格内守过敌方阶段。救援可选。', 'info');
    } else {
      b.field.opened.push(node.id);
      const text = node.id === 'gauge' ? actor.name + '把水压表送回西岸。' : actor.name + '完成了' + node.name + '的校验。';
      log(b,text,'success',{visual:{kind:'interact',actor:actor.id,interaction:'valve',to:node}});
      if (b.field.staged && b.mission === 'foundry' && b.field.opened.length === 2) {
        b.field.carrier = actor.id;
        log(b, '双闸复位，' + actor.name + '拿到了水压表。请护送至西岸 B5 一格内交表。', 'success');
      }
    }
    if (b.field.staged) expeditionPatrol(b);
    actor.xp+=18; actor.acted=true;
    b.units.forEach(u=>{u.start=null});
  } else if (action.type === 'RALLY') {
    const recipients=rallyRecipients(b,actor);
    if (!b.field || !b.field.charges || !recipients.length) return current;
    const corps=b.field.corps;
    checkpoint(b,actor.name+'召集'+CORPS[corps].name);
    b.field.charges--; actor.xp+=10; actor.acted=true; b.units.forEach(u=>{u.start=null});
    for(const ally of recipients) {
      if(corps==='medics') ally.hp=Math.min(ally.maxHp,ally.hp+10); else ally.shield=6;
      log(b,CORPS[corps].name+'接应'+ally.name+'。','success',{visual:{kind:'interact',actor:actor.id,target:ally.id,interaction:'rally',effect:corps==='engineers'?'shield':undefined,hp:ally.hp,shield:ally.shield,to:{x:ally.x,y:ally.y}}});
    }
  } else if (action.type === 'POTION') {
    if (actor.potions <= 0 || actor.hp === actor.maxHp) return current;
    checkpoint(b, `${actor.name}使用药剂`);
    b.units.forEach(u => { u.start = null; });
    const heal = Math.min(15, actor.maxHp - actor.hp); actor.hp += heal; actor.potions--; actor.acted = true; actor.start = null;
    log(b, `${actor.name}使用药剂，恢复${heal}生命。`, 'heal', { target: actor.id, amount: heal, visual: { kind: 'heal', actor: actor.id, target: actor.id, hp: actor.hp, interaction: 'potion' } });
  } else if (action.type === 'WAIT') {
    checkpoint(b, `${actor.name}待命`); b.units.forEach(u => { u.start = null; }); actor.acted = true;
    log(b, `${actor.name}结束行动。`, 'info', { visual: { kind: 'wait', actor: actor.id } });
  } else if (action.type === 'INTERACT') {
    if (b.mission !== 'bridge') return current;
    if (action.what === 'device') {
      if (b.device || distance(actor, { x: 10, y: 2 }) > (actor.hero === 'natasha' ? 2 : 1)) return current;
      checkpoint(b, `${actor.name}关闭调配器`); b.device = true; actor.xp += 20;
      log(b, `${actor.name}关闭调配器，取得权限印记。桥面脉冲已解除。`, 'success', { visual: { kind: 'interact', actor: actor.id, interaction: 'device', to: { x: 10, y: 2 } } });
    } else if (action.what === 'cache') {
      if (b.cache || distance(actor, { x: 3, y: 7 }) > 1) return current;
      checkpoint(b, `${actor.name}取回药箱`); b.cache = true; actor.potions++; actor.xp += 10;
      log(b, `${actor.name}取回药箱，获得1瓶药剂，战后额外补给+2。`, 'success', { visual: { kind: 'interact', actor: actor.id, interaction: 'cache', to: { x: 3, y: 7 } } });
    } else if (action.what === 'escort') {
      const wagon = b.units.find(u => u.id === action.target && u.side === 'neutral' && alive(u));
      if (!wagon || distance(actor, wagon) > 1 || !wagonAdvance(b,wagon,3)) return current;
      checkpoint(b, `${actor.name}护送${wagon.name}`);
      log(b, `${actor.name}示意${wagon.name}前进。`, 'info', { visual: { kind: 'interact', actor: actor.id, target: wagon.id, interaction: 'escort' } });
      advanceWagon(b, wagon, 3); actor.xp += 10;
    } else if (action.what === 'exit') {
      if (actor.hero !== 'lan' || actor.x < 12 || ![4, 5].includes(actor.y) || rescuedCount(b) < 1) return current;
      checkpoint(b, `${actor.name}完成撤离`); b.status = 'won'; b.reason = '人和账册，一起回到了东岸。';
      log(b, `撤离成功！${rescuedCount(b)}辆难民车获救。`, 'success', { visual: { kind: 'interact', actor: actor.id, interaction: 'exit' } });
    }
    b.units.forEach(u => { u.start = null; }); actor.acted = true;
  }
  warnBridgeEvents(b); checkOutcome(b);
  announceEliteChanges(current,b);
  return b;
}

export function threatCells(b: BattleCore): Set<string> {
  const result = new Set<string>();
  for (const u of b.units.filter(u => u.side === 'enemy' && alive(u))) {
    if (!actionUsable(u, 'attack')) continue;
    for (const k of movement(b, u).keys()) {
      const [x, y] = k.split(',').map(Number);
      for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
        const p = { x: tx, y: ty }, d = distance({ x, y }, p);
        if (d >= u.range[0] && d <= u.range[1] && passable(b, p) && lineClear(b, { x, y }, p)) result.add(key(p));
      }
    }
  }
  return result;
}
