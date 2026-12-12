import type { Growth, HeroId, Stats } from './types';

export const levelCap = 100;
export const experienceStep = 60;
type Talent = Exclude<keyof Stats, 'move'>;
type Increases = Record<Talent | 'strength', number>;

export const statNames: Record<keyof Increases, string> = {
  hp: '生命',
  power: '攻击',
  strength: '力量',
  def: '物防',
  res: '魔防',
  speed: '速度',
  skill: '技巧',
  luck: '幸运',
};

const routes = {
  hp: { name: '先锋', benefit: '生命越高，越能承受连续攻击。' },
  def: { name: '重卫', benefit: '物防抵挡物理伤害，适合守住路口。' },
  speed: { name: '游击', benefit: '速度提高攻速。普通攻击时攻速领先4点且耐久充足即可追击。' },
  skill: { name: '精准', benefit: '每点技巧增加2点命中，每2点技巧增加1点暴击。' },
  res: { name: '抗魔', benefit: '魔防抵挡术式伤害，适合迎击术师。' },
  luck: { name: '支援', benefit: '幸运提高自身命中，降低敌人的命中与暴击。' },
};

export const growthDirections = Object.values(routes).map((route) => route.name);

// Identity determines the route, independent of the equipped career, training,
// order of recruitment or deployment slot. One cycle spans levels 2,3,4,5.
type Pattern = readonly [keyof typeof routes, Talent, Talent];
const patterns = {
  zhao: ['hp', 'def', 'skill'],
  nezha: ['hp', 'power', 'speed'],
  yang: ['hp', 'power', 'def'],
  guanyu: ['hp', 'power', 'skill'],
  zhangfei: ['hp', 'def', 'res'],
  thor: ['hp', 'power', 'res'],
  tianhua: ['hp', 'skill', 'speed'],
  freyr: ['hp', 'luck', 'def'],

  brun: ['def', 'res', 'hp'],
  guyan: ['def', 'hp', 'power'],
  ron: ['def', 'res', 'luck'],
  tyr: ['def', 'hp', 'luck'],
  tuxing: ['def', 'speed', 'skill'],
  cangjing: ['def', 'skill', 'hp'],
  heimdall: ['def', 'res', 'skill'],
  chiqian: ['def', 'res', 'power'],
  yueying: ['def', 'luck', 'skill'],

  natasha: ['speed', 'skill', 'luck'],
  alu: ['speed', 'hp', 'skill'],
  sam: ['speed', 'hp', 'luck'],
  leizhen: ['speed', 'power', 'hp'],
  sun: ['speed', 'skill', 'power'],
  matt: ['speed', 'def', 'skill'],
  ginny: ['speed', 'res', 'power'],
  janet: ['speed', 'power', 'luck'],
  suiyu: ['speed', 'res', 'hp'],
  ganning: ['speed', 'power', 'def'],

  huang: ['skill', 'power', 'luck'],
  clint: ['skill', 'speed', 'def'],
  skadi: ['skill', 'speed', 'power'],
  liang: ['skill', 'res', 'luck'],
  neville: ['skill', 'def', 'hp'],
  cenfeng: ['skill', 'luck', 'speed'],
  kira: ['skill', 'res', 'power'],
  yinsuo: ['skill', 'hp', 'power'],
  yunxiao: ['skill', 'res', 'speed'],

  harry: ['res', 'power', 'speed'],
  luna: ['res', 'luck', 'skill'],
  jiang: ['res', 'skill', 'power'],
  lio: ['res', 'power', 'luck'],
  zhouyu: ['res', 'power', 'hp'],
  hermione: ['res', 'def', 'hp'],
  moran: ['res', 'def', 'power'],

  lan: ['luck', 'hp', 'def'],
  eve: ['luck', 'speed', 'res'],
  eir: ['luck', 'res', 'def'],
  lingcao: ['luck', 'skill', 'hp'],
  shuodeng: ['luck', 'hp', 'res'],
  sangyu: ['luck', 'skill', 'def'],
  longji: ['luck', 'skill', 'res'],
  freya: ['luck', 'hp', 'speed'],
} as const satisfies Record<string, Pattern>;

const pointValue = (stat: Talent) => (stat === 'hp' ? 2 : 1);
export function growthRoute(hero: HeroId) {
  const [primary, first, second] = patterns[hero];
  return { ...routes[primary], primary, first, second };
}

export function talentAt(hero: HeroId, level: number) {
  const [primary, first, second] = patterns[hero];
  const stat = level % 2 === 0 ? primary : level % 4 === 3 ? first : second;
  return statNames[stat] + '+' + pointValue(stat);
}

// Keep the 0.11 baseline. Subtract cumulative counts at both endpoints so
// several level-ups and reserve coaching are identical to sequential gains.
export function levelGains(hero: HeroId, from: number, to: number): Increases {
  const [primary, first, second] = patterns[hero];
  const levels = to - from;
  const count = (period: number, shift: number) =>
    Math.floor((to + shift) / period) - Math.floor((from + shift) / period);
  const guard = count(2, -1);
  const change: Increases = {
    hp: 2 * levels,
    power: levels,
    strength: levels,
    def: guard,
    res: guard,
    speed: 0,
    skill: 0,
    luck: 0,
  };
  change[primary] += count(2, 0) * pointValue(primary);
  change[first] += count(4, 1) * pointValue(first);
  change[second] += count(4, -1) * pointValue(second);
  return change;
}

export function growthText(hero: HeroId, from: number, to: number) {
  const changes = levelGains(hero, from, to);
  const joint = changes.def === changes.res;
  return (Object.keys(statNames) as (keyof Increases)[])
    .filter((key) => changes[key] && !(joint && key === 'res'))
    .map((key) => (joint && key === 'def' ? '双防' : statNames[key]) + '+' + changes[key])
    .join(' · ');
}

export function grantExperience(g: Growth, earned: number): Growth {
  const total = g.xp + earned;
  const level = Math.min(levelCap, g.level + Math.floor(total / experienceStep));
  return { ...g, level, xp: level === levelCap ? 0 : total % experienceStep };
}
