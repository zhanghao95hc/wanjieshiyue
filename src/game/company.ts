import { harborRecruits, HARBOR_CREWS, specialtyText } from './harbor-crews';
import type { Campaign, DialogueLine, Hero, HeroId, Skill, Stats } from './types';

export const WORLDS = ['维兰', '巫师世界', '三国', '漫威', '封神', '北欧'] as const;
type World = (typeof WORLDS)[number];
export const WAVES = [
  ['alu', 'neville', 'huang', 'clint', 'yang', 'eir'],
  ['guyan', 'ron', 'guanyu', 'sam', 'leizhen', 'skadi'],
  ['lingcao', 'luna', 'sun', 'matt', 'tuxing', 'tyr', ...HARBOR_CREWS[0]],
  ['shuodeng', 'ginny', 'zhangfei', 'janet', 'jiang', 'thor', ...HARBOR_CREWS[1]],
  HARBOR_CREWS[2],
] as const;
export type RecruitId = (typeof WAVES)[number][number];
export const RECRUITS = WAVES.flat();
export function isRecruit(id: string): id is RecruitId {
  return (RECRUITS as readonly string[]).includes(id);
}
const founders: Record<Exclude<HeroId, RecruitId>, World> = {
  lan: '维兰',
  eve: '维兰',
  harry: '巫师世界',
  hermione: '巫师世界',
  zhao: '三国',
  liang: '三国',
  natasha: '漫威',
  nezha: '封神',
  brun: '北欧',
};
export function worldOf(id: HeroId): World {
  if (!isRecruit(id)) return founders[id];
  const wave = WAVES.find((row) => (row as readonly string[]).includes(id))!;
  return WORLDS[(wave as readonly string[]).indexOf(id) % WORLDS.length];
}

export function companyChapter(c: Campaign): number {
  if (c.expedition) return c.expedition.mission === 'beacon' ? 5 : c.expedition.mission === 'kiln' ? 4 : 3;
  if (c.route || c.stage === 'council') return 2;
  if (
    ['camp', 'bridgeIntro', 'outro', 'complete'].includes(c.stage) ||
    c.battle?.mission === 'bridge' ||
    c.result?.mission === 'bridge'
  )
    return 1;
  return 0;
}
export function welcomeRecruits(c: Campaign): Campaign {
  const chapter = companyChapter(c);
  const missing = WAVES.slice(0, chapter)
    .flat()
    .filter((id) => !c.roster[id]);
  if (!missing.length) return c;
  const roster = { ...c.roster };
  for (const id of missing) {
    const wave = WAVES.findIndex((row) => (row as readonly string[]).includes(id));
    roster[id] = { level: Math.max(1, wave + 1), xp: 0, attack: 0, guard: 0, focus: 'attack' };
  }
  return { ...c, roster };
}

const kits = {
  runner: [28, 16, 15, 16, 9, 7, 8, 7],
  builder: [37, 19, 12, 8, 7, 14, 7, 4],
  herbal: [28, 13, 15, 12, 10, 7, 14, 5],
  archer: [29, 18, 17, 11, 7, 8, 7, 5],
  duelist: [30, 17, 15, 16, 8, 9, 8, 6],
  mage: [27, 18, 14, 11, 9, 6, 15, 5],
  fighter: [35, 21, 13, 10, 7, 12, 8, 5],
  sentinel: [39, 17, 12, 8, 7, 15, 11, 4],
  scout: [28, 16, 16, 15, 10, 7, 9, 7],
} satisfies Record<string, number[]>;
const extras = {
  splash: '命中后，目标相邻的其他敌人各受4点伤害，护盾优先吸收。',
  siphon: '命中后，按本击实际生命伤害为自己回复，最多8点。',
  brace: '命中后，自身获得至少6点护盾，可抵挡反击。',
  cleanse: '同时解除目标的灼烧、定身、缴械和破甲。',
  pulse: '同时为目标相邻的其他友军及护送对象各恢复5点生命。',
};
export const TACTIC_TEXT = extras;
const effectText: Record<NonNullable<Skill['effect']>, string> = {
  burn: '命中后灼烧，目标下次行动后受3点伤害。',
  root: '命中后定身至目标下次行动结束。',
  break: '命中后令目标物防降低4点，持续至其下次行动结束。',
  disarm: '命中后缴械，物理敌人无法反击或使用武器一次。',
  shield: '为目标补至至少4点护盾。',
};
export type Recipe = {
  name: string;
  role: string;
  weapon: string;
  kit: keyof typeof kits;
  magic: boolean;
  range: [number, number];
  technique: string;
  reach: [number, number];
  bonus: number;
  uses: number;
  effect?: Skill['effect'];
  tactic?: Skill['tactic'];
  heal?: boolean;
  voice: string;
};
const recipes: Record<RecruitId, Recipe> = {
  ...harborRecruits,
  alu: {
    name: '阿芦',
    role: '牵索跑船人',
    weapon: '缆钩手弩',
    kit: 'runner',
    magic: false,
    range: [1, 2],
    technique: '系桩绳',
    reach: [1, 2],
    bonus: 0,
    uses: 3,
    effect: 'root',
    voice: '车过桥要两根绳，一根牵车，另一根留给掉队的人。',
  },
  neville: {
    name: '纳威',
    role: '草药陷阵师',
    weapon: '榛枝魔杖',
    kit: 'mage',
    magic: true,
    range: [1, 2],
    technique: '缠岸藤床',
    reach: [2, 3],
    bonus: 0,
    uses: 2,
    effect: 'root',
    tactic: 'splash',
    voice: '我在桥墩下试过了，这种藤遇到急流反而抓得更紧。',
  },
  huang: {
    name: '黄忠',
    role: '长程狙手',
    weapon: '铁胎长弓',
    kit: 'archer',
    magic: false,
    range: [2, 3],
    technique: '听弦贯甲',
    reach: [3, 5],
    bonus: 2,
    uses: 2,
    effect: 'break',
    voice: '桥东那面盾有一道接缝。把近处让给年轻人，我在这儿看得清。',
  },
  clint: {
    name: '鹰眼',
    role: '索箭掩护手',
    weapon: '滑轮弓',
    kit: 'archer',
    magic: false,
    range: [2, 3],
    technique: '缴械索箭',
    reach: [2, 4],
    bonus: 1,
    uses: 3,
    effect: 'disarm',
    voice: '不用射中握刀的手。把刀和桥栏拴在一起也行。',
  },
  yang: {
    name: '杨戬',
    role: '巡隘破阵将',
    weapon: '三尖两刃刀',
    kit: 'fighter',
    magic: false,
    range: [1, 1],
    technique: '照隙斩',
    reach: [1, 2],
    bonus: 3,
    uses: 2,
    effect: 'break',
    tactic: 'brace',
    voice: '桥面看似完整，风却从石缝里冒出来。让我去前面。',
  },
  eir: {
    name: '埃尔',
    role: '净创医师',
    weapon: '花楸枝',
    kit: 'herbal',
    magic: true,
    range: [1, 2],
    technique: '清泉敷创',
    reach: [0, 3],
    bonus: 12,
    uses: 4,
    heal: true,
    tactic: 'cleanse',
    voice: '伤员车先停片刻。染灰的绷带要换，我随车走。',
  },
  guyan: {
    name: '顾砚',
    role: '铆盾桥匠',
    weapon: '铆钉锤',
    kit: 'builder',
    magic: false,
    range: [1, 1],
    technique: '架梁式',
    reach: [1, 1],
    bonus: 4,
    uses: 3,
    tactic: 'brace',
    voice: '听证庭的门框也是我钉的。门里的人还没说完，门就得撑住。',
  },
  ron: {
    name: '罗恩',
    role: '棋阵守卫',
    weapon: '棋纹魔杖',
    kit: 'sentinel',
    magic: true,
    range: [1, 2],
    technique: '易位护城',
    reach: [0, 3],
    bonus: 8,
    uses: 3,
    heal: true,
    effect: 'shield',
    voice: '我下棋时常把车放在这里，挡着这条线，他们就碰不到后排。',
  },
  guanyu: {
    name: '关羽',
    role: '列阵刀将',
    weapon: '偃月刀',
    kit: 'fighter',
    magic: false,
    range: [1, 1],
    technique: '横刀分阵',
    reach: [1, 1],
    bonus: 5,
    uses: 2,
    tactic: 'splash',
    voice: '证人要过东门？让他直走。两边的路，我来拦。',
  },
  sam: {
    name: '猎鹰',
    role: '翼装急援员',
    weapon: '翼尖投矛',
    kit: 'scout',
    magic: false,
    range: [1, 2],
    technique: '低空投医',
    reach: [1, 4],
    bonus: 11,
    uses: 3,
    heal: true,
    tactic: 'pulse',
    voice: '上面能看见整条撤离道。举块白布，我就知道该往哪里送药。',
  },
  leizhen: {
    name: '雷震子',
    role: '霆翼突袭手',
    weapon: '风雷棍',
    kit: 'scout',
    magic: true,
    range: [1, 2],
    technique: '落雷并响',
    reach: [1, 3],
    bonus: 2,
    uses: 2,
    tactic: 'splash',
    voice: '听见第一声雷别急着跑，那是我给送信人让路的信号。',
  },
  skadi: {
    name: '斯卡蒂',
    role: '霜径猎手',
    weapon: '雪脊长弓',
    kit: 'archer',
    magic: false,
    range: [2, 3],
    technique: '冻土埋索',
    reach: [3, 4],
    bonus: 3,
    uses: 3,
    effect: 'root',
    voice: '石板上没留脚印，车轴上却有冻泥。我知道信使走的是哪条街。',
  },
  lingcao: {
    name: '铃草',
    role: '堤岸药师',
    weapon: '采药镰',
    kit: 'herbal',
    magic: false,
    range: [1, 1],
    technique: '沿堤分药',
    reach: [0, 2],
    bonus: 14,
    uses: 3,
    heal: true,
    tactic: 'pulse',
    voice: '泵房一响，喊话就听不清了。让伤员靠在一起，我沿堤分药。',
  },
  luna: {
    name: '卢娜',
    role: '引灯巡查员',
    weapon: '银穗魔杖',
    kit: 'mage',
    magic: true,
    range: [2, 3],
    technique: '引路灯影',
    reach: [1, 4],
    bonus: 7,
    uses: 3,
    heal: true,
    effect: 'shield',
    tactic: 'cleanse',
    voice: '灯投在墙上的水纹比尺子高。我想先去那儿看看。',
  },
  sun: {
    name: '孙尚香',
    role: '机动弩手',
    weapon: '束腕短弓',
    kit: 'runner',
    magic: false,
    range: [1, 2],
    technique: '火羽疾射',
    reach: [1, 3],
    bonus: 3,
    uses: 3,
    effect: 'burn',
    voice: '闸盘怕火，我知道。箭只落在守卫脚边那卷干索上。',
  },
  matt: {
    name: '夜魔侠',
    role: '近身截击手',
    weapon: '回声双棍',
    kit: 'duelist',
    magic: false,
    range: [1, 1],
    technique: '听劲夺械',
    reach: [1, 1],
    bonus: 4,
    uses: 3,
    effect: 'disarm',
    tactic: 'siphon',
    voice: '铁门后有两个人。一个在转钥匙，另一个的脚步一直没动。',
  },
  tuxing: {
    name: '土行孙',
    role: '地脉缚手',
    weapon: '点地棍',
    kit: 'runner',
    magic: false,
    range: [1, 1],
    technique: '捆仙截步',
    reach: [1, 3],
    bonus: 2,
    uses: 3,
    effect: 'root',
    tactic: 'brace',
    voice: '水不是从闸门漏的。听，脚底下还有一道细流。',
  },
  tyr: {
    name: '提尔',
    role: '誓约壁卫',
    weapon: '刻誓铁剑',
    kit: 'sentinel',
    magic: false,
    range: [1, 1],
    technique: '守闸之誓',
    reach: [0, 1],
    bonus: 13,
    uses: 4,
    heal: true,
    effect: 'shield',
    voice: '把守闸的名字写进轮值簿。第一个写我。',
  },
  shuodeng: {
    name: '朔灯',
    role: '巡夜灯守',
    weapon: '引灯长杖',
    kit: 'herbal',
    magic: true,
    range: [1, 2],
    technique: '渡口长明',
    reach: [0, 4],
    bonus: 9,
    uses: 3,
    heal: true,
    tactic: 'pulse',
    voice: '泵房的灯平日只朝一岸。今晚我拧过来，两岸都看得见。',
  },
  ginny: {
    name: '金妮',
    role: '飞掠咒手',
    weapon: '赤榆魔杖',
    kit: 'scout',
    magic: true,
    range: [1, 2],
    technique: '穿烟火线',
    reach: [1, 2],
    bonus: 3,
    uses: 2,
    effect: 'burn',
    tactic: 'splash',
    voice: '烟比屋脊低了。我能绕到后面，让堵在炉口的人散开。',
  },
  zhangfei: {
    name: '张飞',
    role: '喝阵重矛手',
    weapon: '丈八蛇矛',
    kit: 'fighter',
    magic: false,
    range: [1, 2],
    technique: '裂阵一喝',
    reach: [1, 2],
    bonus: 4,
    uses: 2,
    effect: 'disarm',
    tactic: 'brace',
    voice: '我嗓门大，汽炉响也盖不住。要关阀就听我报数！',
  },
  janet: {
    name: '黄蜂女',
    role: '穿隙刺探手',
    weapon: '蜂针发射器',
    kit: 'scout',
    magic: true,
    range: [1, 2],
    technique: '蜂针蚀甲',
    reach: [1, 3],
    bonus: 1,
    uses: 3,
    effect: 'break',
    tactic: 'siphon',
    voice: '阀门有三处缝隙。最窄的那一处，正好让我先看看。',
  },
  jiang: {
    name: '姜子牙',
    role: '远阵策师',
    weapon: '杏黄令杖',
    kit: 'mage',
    magic: true,
    range: [2, 3],
    technique: '列旗解厄',
    reach: [1, 4],
    bonus: 10,
    uses: 3,
    heal: true,
    tactic: 'cleanse',
    voice: '要先暖哪一岸，你来定。我把另一岸等待的时辰也记下来。',
  },
  thor: {
    name: '索尔',
    role: '雷锤破围者',
    weapon: '雷鸣重锤',
    kit: 'builder',
    magic: false,
    range: [1, 1],
    technique: '锤鸣四彻',
    reach: [1, 2],
    bonus: 4,
    uses: 2,
    effect: 'break',
    tactic: 'splash',
    voice: '炉壁太薄，别朝那儿砸。把他们引到铁砧旁，我再落锤。',
  },
};

function buildRecruit(id: RecruitId): Hero {
  const r = recipes[id];
  const [hp, power, skill, speed, luck, def, res, move] = kits[r.kit];
  const stats: Stats = { hp, power, skill, speed, luck, def, res, move };
  const detail = [
    r.heal ? `恢复目标${r.bonus}点生命。` : `攻击威力+${r.bonus}。`,
    r.effect && effectText[r.effect],
    r.tactic && extras[r.tactic],
    specialtyText(id) && specialtyText(id) + '。',
  ]
    .filter(Boolean)
    .join('');
  const chapter = WAVES.findIndex((row) => (row as readonly string[]).includes(id)) + 1;
  return {
    id,
    name: r.name,
    role: r.role,
    origin: worldOf(id),
    weapon: r.weapon,
    quote: r.voice,
    bio: `第${chapter}章随队。${worldOf(id) === '漫威' ? '在棋盘上以星港机关化身行动。' : worldOf(id) === '巫师世界' ? '出战时穿戴学宫的面具战装。' : ''}${r.voice}`,
    stats,
    magic: r.magic,
    range: r.range,
    weight: r.kit === 'builder' || r.kit === 'fighter' ? 7 : r.magic ? 2 : 4,
    accuracy: r.kit === 'archer' ? 92 : 86,
    crit: r.kit === 'duelist' ? 8 : 3,
    signature: {
      name: r.technique,
      description: `${r.reach[0]}—${r.reach[1]}格，${detail}每战${r.uses}次。`,
      kind: r.heal ? 'heal' : 'damage',
      range: r.reach,
      bonus: r.bonus,
      uses: r.uses,
      effect: r.effect,
      tactic: r.tactic,
    },
  };
}
export const COMPANY_HEROES = Object.fromEntries(RECRUITS.map((id) => [id, buildRecruit(id)])) as Record<
  RecruitId,
  Hero
>;

export function arrivalDialogue(c: Campaign, party: HeroId[]): DialogueLine[] {
  if (!['bridgeIntro', 'finalIntro', 'foundryIntro', 'kilnIntro', 'beaconIntro'].includes(c.stage)) return [];
  const arrivals: readonly HeroId[] = WAVES[companyChapter(c) - 1] ?? [];
  return party
    .filter(isRecruit)
    .filter((id) => arrivals.includes(id))
    .slice(0, 2)
    .map((id) => ({
      speaker: id,
      name: COMPANY_HEROES[id].name,
      text: COMPANY_HEROES[id].quote,
    }));
}
