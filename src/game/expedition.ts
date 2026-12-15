import { beaconDrill, beaconLines, heatLegacy } from './beacon-story';
import { isRecruit } from './company';
import { ALL_HERO_IDS, HERO_IDS, HEROES, MISSION_INFO } from './data';
import type {
  BattleCore,
  Campaign,
  CampaignAction,
  DialogueLine,
  ExpeditionMission,
  Expedition,
  HeroId,
  Point,
  Unit,
} from './types';

// A loaded pre-0.12 battle keeps its original win conditions, regardless of difficulty.
export function missionBriefing(b: BattleCore) {
  const base = MISSION_INFO[b.mission];
  if (b.field?.staged && b.mission === 'foundry') {
    return {
      ...base,
      objective: '复位双闸，携表返回 B5，保全队长',
      sub: '先击退守卫。首闸引来巡兵，最后开闸者携表，到 B5 一格内交表。',
    };
  }
  if (b.field && b.mission === 'kiln') {
    const task = HEAT[b.field.priority].task;
    return b.field.staged
      ? { ...base, objective: '护送暖炉车至阀旁，接通供暖，保全队长', sub: '每轮可护送一次。' + task }
      : { ...base, sub: task };
  }
  if (b.field?.staged && b.mission === 'beacon') {
    return {
      ...base,
      objective: '点亮双灯，分守两端，发出信号，保全队长',
      sub: '双灯亮后，J6 和 M6 各留一人守过敌方阶段。第 5 轮结束前可救艇。',
    };
  }
  return base;
}

export const isExpedition = (mission: string): mission is ExpeditionMission =>
  mission === 'foundry' || mission === 'kiln' || mission === 'beacon';
export const chapterRoster = (c: Campaign): HeroId[] => ALL_HERO_IDS.filter((id) => !!c.roster[id]);
export const activeParty = (c: Campaign): HeroId[] => c.expedition?.party ?? c.lineup ?? HERO_IDS;
export const CORPS = {
  engineers: { name: '堤岸工班', effect: '为本人及两格内的我方单位补至至少6点护盾。' },
  medics: { name: '巡灯医队', effect: '为本人及两格内的我方单位各恢复10点生命。' },
};
export const HEAT = {
  ward: { name: '先暖病舍', task: '开启南阀后，连续两次敌方阶段结束时有伙伴在南阀一格内值守。' },
  pump: { name: '先暖泵房', task: '开启北阀并击退东侧截流监工。两个目标可按任意顺序完成。' },
};
export const fieldStories: Record<
  ExpeditionMission,
  { title: string; pair: [HeroId, HeroId]; lines: DialogueLine[] }
> = {
  beacon: beaconDrill,
  foundry: {
    title: '木尺上的缺口',
    pair: ['hermione', 'liang'],
    lines: [
      {
        speaker: 'hermione',
        name: '赫敏',
        text: '这把尺缺了一角。我以为是摔的，直到看见每家门框上都有同样的刻痕。',
      },
      {
        speaker: 'liang',
        name: '诸葛亮',
        text: '他们以前靠它传水讯。我抄图时嫌那些刻痕太乱，把它们擦了。借我一支笔吧。',
      },
      { speaker: 'hermione', name: '赫敏', text: '先练一遍。要我举尺为你指方向，还是你看见险情就拉住我？' },
    ],
  },
  kiln: {
    title: '交班前的一块布',
    pair: ['eve', 'brun'],
    lines: [
      {
        speaker: 'eve',
        name: '伊芙',
        text: '这块旧披风是你的？车翻的时候，有人用它把一个孩子裹得严严实实。我洗了三回，烟味还是在。',
      },
      {
        speaker: 'brun',
        name: '布伦希尔德',
        text: '留给你吧。上回烟一起来，我找了你整整半条街。今天至少约个记号。',
      },
      {
        speaker: 'eve',
        name: '伊芙',
        text: '那就把布系高些。我们约好，是用它指路，还是看见它就回来护住彼此？',
      },
    ],
  },
};
export const drillEffects = { signal: '两格内彼此命中 +8', shelter: '两格内彼此双防 +2' };
export const lessonNotes: Partial<Record<HeroId, string>> = {
  alu: '阿芦教你用拇指压住绳结。潮水一推，打紧的结也得留出能解开的余地。',
  shuodeng: '朔灯在雾玻璃上点了三下，这次他等你敲回去，才擦掉指印。',
  hermione: '赫敏拆开校验尺，让你亲手试了一次。升上来的浮标比账册上的读数低整整一格。',
  liang: '诸葛亮把阵图放在水槽边，抽掉一枚木桩。最先被冲走的是标在背风处的药箱。',
  eve: '伊芙把手套递给你。戴着它打一个药包的结，你才明白雪地里不能一面记数、一面救人。',
};
export interface FieldNode extends Point {
  id: string;
  name: string;
}
const gates: FieldNode[] = [
  { id: 'north', name: '北闸', x: 9, y: 2 },
  { id: 'south', name: '南闸', x: 11, y: 7 },
];
const gauge: FieldNode = { id: 'gauge', name: '交表台', x: 1, y: 4 };
const valves = {
  ward: { id: 'south', name: '病舍南阀', x: 10, y: 7 },
  pump: { id: 'north', name: '泵房北阀', x: 10, y: 2 },
};
const lights: FieldNode[] = [
  { id: 'north', name: '北引灯', x: 9, y: 2 },
  { id: 'south', name: '南引灯', x: 9, y: 8 },
];
const harbor: FieldNode[] = [
  ...lights,
  { id: 'rescue', name: '救生绞盘', x: 9, y: 5 },
  { id: 'signal', name: '灯塔', x: 12, y: 5 },
];
export const rescueDeadline = 5;
export function deploymentNodes(ex: Expedition, staged: boolean): FieldNode[] {
  if (ex.mission === 'beacon') return harbor;
  if (ex.mission === 'foundry') return staged ? [...gates, gauge] : gates;
  const valve = valves[ex.priority];
  return staged ? [{ id: 'heater', name: '暖炉车', x: 1, y: 4 }, valve] : [valve];
}
const gap = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const bothLights = (b: BattleCore) => lights.every((n) => b.field?.opened.includes(n.id));
export function relayPosts(b: BattleCore) {
  return b.mission === 'beacon' && b.field?.staged && !b.field.held && bothLights(b) ? harbor.slice(2) : [];
}
export function staffed(b: BattleCore, node: FieldNode) {
  return b.units.some((u) => u.side === 'ally' && u.hp > 0 && !u.escaped && gap(u, node) <= 1);
}
export const heaterCart = (b: BattleCore) => b.units.find((u) => u.id === 'heater');
export function cartDelivered(b: BattleCore) {
  const cart = heaterCart(b);
  return !!cart && cart.hp > 0 && !!b.field && gap(cart, valves[b.field.priority]) <= 1;
}
// The cart stays on the open depot floor between B5 and the chosen valve.
// It can roll through allies, never stop on them, and cannot pass an enemy.
export function cartDestination(b: BattleCore, escort?: Unit) {
  const cart = heaterCart(b);
  if (!cart || !b.field || cart.hp <= 0 || cartDelivered(b)) return;
  const goal = valves[b.field.priority];
  const occupied = b.units
    .filter((u) => u.hp > 0 && !u.escaped)
    .map((u) => (escort && u.id === escort.id ? escort : u));
  let best: Point | undefined;
  function advance(p: Point, steps: number) {
    if (!steps || gap(p, goal) <= 1) return;
    const approaches: Point[] = [];
    if (p.x < goal.x) approaches.push({ x: p.x + 1, y: p.y });
    if (p.y !== goal.y) approaches.push({ x: p.x, y: p.y + Math.sign(goal.y - p.y) });
    for (const next of approaches) {
      const unit = occupied.find((u) => gap(u, next) === 0);
      if (unit && unit.side !== 'ally') continue;
      if (!unit && (!best || gap(next, goal) < gap(best, goal))) best = next;
      advance(next, steps - 1);
    }
  }
  advance(cart, 3);
  return best;
}
export function cartProgress(b: BattleCore) {
  const cart = heaterCart(b);
  if (!cart || cart.hp <= 0) return '损毁';
  if (cartDelivered(b)) return '已送达';
  const dest = cartDestination(b);
  if (b.field?.pushed === b.turn) return '本轮已护送';
  return dest ? '相邻护送至 ' + String.fromCharCode(65 + dest.x) + (dest.y + 1) : '前路受阻';
}
export function beaconTideRows(b: BattleCore): number[] {
  if (b.mission !== 'beacon' || !b.field) return [];
  if (b.turn % 2 === 0) return [5];
  return lights.filter((n) => !b.field!.opened.includes(n.id)).map((n) => n.y);
}
export function firstLight(b: BattleCore) {
  if (b.mission === 'beacon') return b.field?.opened.find((id) => id === 'north' || id === 'south');
}
export function fieldNodes(b: BattleCore): FieldNode[] {
  if (!b.field) return [];
  if (b.mission === 'beacon') return harbor;
  if (b.mission === 'foundry') return b.field.carrier ? [...gates, gauge] : gates;
  const valve = valves[b.field.priority];
  const cart = heaterCart(b);
  return cart ? [valve, { id: 'heater', name: '暖炉车', x: cart.x, y: cart.y }] : [valve];
}
export function guarded(b: BattleCore, n: FieldNode) {
  if (n.id === 'heater') return cartDelivered(b) || b.field?.pushed === b.turn;
  if (b.mission === 'beacon') {
    if (n.id === 'signal') return !bothLights(b) || !!relayPosts(b).length;
    if (n.id === 'rescue') return b.turn > rescueDeadline && !b.cache;
  }
  return b.mission === 'foundry' && b.units.some((u) => u.id === 'keeper-' + n.id && u.hp > 0);
}
export function beaconState(b: BattleCore, n: FieldNode) {
  const done = b.field?.opened.includes(n.id);
  if (n.id === 'signal')
    return done ? '已发信号' : !bothLights(b) ? '待双灯' : guarded(b, n) ? '待接应' : '可发信号';
  if (n.id === 'rescue')
    return done ? '已救援' : guarded(b, n) ? '已错过' : b.turn === rescueDeadline ? '最后一轮' : '限第5轮内';
  return done ? '已点亮' : '未点亮';
}
export function fieldMarker(b: BattleCore, n: FieldNode) {
  const done = b.field?.opened.includes(n.id);
  if (n.id === 'heater')
    return cartDelivered(b) ? '✓ 炉车送达' : b.field?.pushed === b.turn ? '炉车 · 已动' : '护送暖炉车';
  if (n.id === 'gauge') return (done ? '✓ ' : '') + '交回水压表';
  if (relayPosts(b).includes(n)) {
    const name = n.id === 'signal' ? '灯塔' : done ? '绞盘✓' : '绞盘';
    return name + (staffed(b, n) ? ' · 守住' : ' · 缺人');
  }
  if (b.mission !== 'beacon' || done) return (done ? '✓ ' : '') + n.name;
  if (n.id === 'rescue') {
    if (b.turn > rescueDeadline) return '救援已过期';
    return b.turn === rescueDeadline ? '绞盘 · 最后' : '绞盘 · ' + rescueDeadline + '轮内';
  }
  return n.id === 'signal' ? '灯塔 · ' + beaconState(b, n) : n.name;
}
export function beaconAction(b: BattleCore, n: FieldNode) {
  if (n.id === 'signal') return '发出归航信号';
  if (n.id === 'rescue') return '绞盘救援 · 补给 +2';
  if (firstLight(b)) return n.id === 'north' ? '点亮北灯 · 北桥退潮' : '点亮南灯 · 南桥退潮';
  return n.id === 'north' ? '先亮北灯 · 全队护盾至少6' : '先亮南灯 · 全队回复8';
}
export function operable(b: BattleCore, u: Unit, n: FieldNode) {
  if (n.id === 'gauge') return b.field?.carrier === u.id && !b.field.opened.includes(n.id) && gap(n, u) <= 1;
  if (n.id === 'heater') return !guarded(b, n) && gap(n, u) <= 1 && !!cartDestination(b, u);
  const remote = u.hero === 'hermione' && (b.mission !== 'beacon' || n.id === 'north' || n.id === 'south');
  return (
    !!b.field &&
    !guarded(b, n) &&
    !b.field.opened.includes(n.id) &&
    Math.abs(n.x - u.x) + Math.abs(n.y - u.y) <= (remote ? 2 : 1)
  );
}
export function rallyRecipients(b: BattleCore, actor: Unit) {
  return b.units.filter(
    (u) =>
      u.side === 'ally' &&
      u.hp > 0 &&
      !u.escaped &&
      Math.abs(u.x - actor.x) + Math.abs(u.y - actor.y) <= 2 &&
      (b.field?.corps === 'medics' ? u.hp < u.maxHp : u.shield < 6),
  );
}
function nodeLabel(node: FieldNode) {
  return `${node.name} ${String.fromCharCode(65 + node.x)}${node.y + 1}`;
}
export function expeditionProgress(b: BattleCore) {
  const f = b.field;
  if (!f) return '';
  if (b.mission === 'beacon') {
    if (f.opened.includes('signal'))
      return b.cache ? '已发出归航信号 · 小艇获救' : '已发出归航信号 · 未能救回小艇';
    const unlit = lights.filter((n) => !f.opened.includes(n.id));
    const relay = relayPosts(b);
    const goal = unlit.length
      ? unlit.map(nodeLabel).join('、') + (f.staged ? ' → 双点值守' : ' 待点亮')
      : relay.length
        ? relay.map((n) => nodeLabel(n) + (staffed(b, n) ? ' 有人' : ' 缺人')).join('、') +
          ' · 各守1格内至敌方阶段结束'
        : '灯塔 M6 发信号';
    const rows = beaconTideRows(b);
    const tide = rows.map((y) => (y === 2 ? '北' : y === 8 ? '南' : '中')).join('');
    const route = f.priority === 'ward' ? '病舍每轮回3' : '泵房潮伤降至2';
    const rescue = b.cache
      ? '已救援'
      : b.turn > rescueDeadline
        ? '已错过救援'
        : b.turn === rescueDeadline
          ? 'J6 救援最后一轮'
          : '第5轮内绞盘 J6 救援';
    return [goal, tide ? tide + '桥涨潮' : '本轮无潮', route, rescue].join(' · ');
  }
  if (b.mission === 'foundry' && f.carrier) {
    const carrier = b.units.find((u) => u.id === f.carrier)!;
    return f.opened.includes('gauge') ? '水压表已交回' : carrier.name + '携表 · 返回西岸 B5 一格内交表';
  }
  if (b.mission === 'foundry')
    return (
      gates
        .map(
          (n) =>
            nodeLabel(n) + ' ' + (f.opened.includes(n.id) ? '已复位' : guarded(b, n) ? '守卫在岗' : '可复位'),
        )
        .join(' · ') +
      (f.staged
        ? ' · 末闸操作人送表至 B5' + (b.reinforcements ? ' · 巡兵已至' : ' · 首闸引来巡兵')
        : b.reinforcements
          ? ' · 东岸巡兵已响应'
          : ' · 第4回合东岸来援')
    );
  const node = valves[f.priority];
  return (
    (f.staged ? '暖炉车 · ' + cartProgress(b) + ' · ' : '') +
    nodeLabel(node) +
    ' ' +
    (f.opened.includes(node.id) ? '已开启' : '待开启') +
    ' · ' +
    (f.priority === 'ward'
      ? `值守 ${f.held}/2 轮`
      : b.units.some((u) => u.id === 'overseer' && u.hp > 0)
        ? '截流监工尚在'
        : '截流监工已撤退')
  );
}
export function openExpedition(c: Campaign): Campaign {
  if (c.stage !== 'complete' || !c.route || c.result?.mission !== c.route || c.expedition) return c;
  const roster = { ...c.roster };
  const level = Math.max(
    2,
    Math.round(HERO_IDS.reduce((sum, id) => sum + roster[id].level, 0) / HERO_IDS.length),
  );
  for (const id of ['hermione', 'liang'] as const)
    roster[id] = { level, xp: 0, attack: 0, guard: 0, focus: id === 'liang' ? 'attack' : 'guard' };
  return {
    ...c,
    roster,
    stage: 'expeditionCamp',
    battle: null,
    expedition: {
      mission: 'foundry',
      party: c.lineup ?? ['lan', 'zhao', 'natasha', 'brun', 'hermione', 'liang'],
      corps: 'engineers',
      priority: 'ward',
    },
    entries: [...c.entries, '盐湾来函。赫敏带来旧闸校验尺，诸葛亮带来调运图，两人编入远征队。'],
  };
}
export function openKiln(c: Campaign): Campaign {
  const ex = c.expedition!;
  const reserve = ex.party.includes('natasha')
    ? 'natasha'
    : ex.party.find((id) => !['lan', 'brun', 'hermione', 'liang'].includes(id))!;
  const level = Math.max(2, c.roster.hermione.level, c.roster.liang.level);
  return {
    ...c,
    battle: null,
    stage: 'expeditionCamp',
    roster: { ...c.roster, eve: { level, xp: 0, attack: 0, guard: 0, focus: 'guard' } },
    expedition: {
      ...ex,
      mission: 'kiln',
      lesson: undefined,
      party: ex.party.some(isRecruit) ? ex.party : ex.party.map((id) => (id === reserve ? 'eve' : id)),
    },
    entries: [
      ...c.entries,
      `盐湾退水，伊芙收拾药箱加入队伍。${ex.party.some(isRecruit) ? '原编队继续执勤。' : HEROES[reserve].name + '暂时轮休，出发前可以重新编队。'}`,
    ],
  };
}
export function prepareExpedition(c: Campaign, a: CampaignAction): Campaign {
  const ex = c.expedition;
  if (c.stage !== 'expeditionCamp' || !ex) return c;
  if (a.type === 'TOGGLE_PARTY') {
    if (a.hero === 'lan' || !chapterRoster(c).includes(a.hero)) return c;
    if (!ex.party.includes(a.hero) && ex.party.length >= 6) return c;
    return {
      ...c,
      expedition: {
        ...ex,
        party: ex.party.includes(a.hero) ? ex.party.filter((id) => id !== a.hero) : [...ex.party, a.hero],
      },
    };
  }
  if (a.type === 'FIELD_DRILL') {
    if (ex.drills?.[ex.mission] || !Object.hasOwn(drillEffects, a.choice)) return c;
    return {
      ...c,
      expedition: { ...ex, drills: { ...ex.drills, [ex.mission]: a.choice } },
      entries: [
        ...c.entries,
        fieldStories[ex.mission].title +
          '。两人约定了' +
          (a.choice === 'signal' ? '指路的信号。' : '相互掩护的记号。'),
      ],
    };
  }
  if (a.type === 'FIELD_LESSON') {
    if (
      ex.lesson ||
      c.taught.includes(a.hero) ||
      !chapterRoster(c).includes(a.hero) ||
      !['attack', 'guard'].includes(a.focus)
    )
      return c;
    const g = c.roster[a.hero],
      name = a.hero === 'lan' ? c.name : HEROES[a.hero].name;
    return {
      ...c,
      expedition: { ...ex, lesson: a.hero },
      taught: [...c.taught, a.hero],
      roster: { ...c.roster, [a.hero]: { ...g, focus: a.focus, [a.focus]: g[a.focus] + 1 } },
      entries: [...c.entries, lessonNotes[a.hero] ?? `${name}与工班完成了一次现场演练。`],
    };
  }
  if (a.type === 'ASSIGN_CORPS' && Object.hasOwn(CORPS, a.corps))
    return { ...c, expedition: { ...ex, corps: a.corps } };
  if (a.type === 'HEAT_PRIORITY' && ex.mission === 'kiln' && Object.hasOwn(HEAT, a.priority))
    return { ...c, expedition: { ...ex, priority: a.priority } };
  if (a.type === 'MARCH' && ex.party.length === 6)
    return {
      ...c,
      stage:
        ex.mission === 'foundry' ? 'foundryIntro' : ex.mission === 'beacon' ? 'beaconIntro' : 'kilnIntro',
      entries: [
        ...c.entries,
        `${CORPS[ex.corps].name}随六人队出发。${ex.mission === 'kiln' ? HEAT[ex.priority].name + '。' : ex.mission === 'beacon' ? heatLegacy[ex.priority] : ''}`,
      ],
    };
  return c;
}

export function expeditionLines(c: Campaign): DialogueLine[] {
  const l = (speaker: HeroId, text: string): DialogueLine => ({
    speaker,
    name: speaker === 'lan' ? c.name : HEROES[speaker].name,
    text,
  });
  if (c.stage === 'beaconIntro' || c.stage === 'beaconEnd') return beaconLines(c);
  if (c.stage === 'foundryIntro')
    return [
      l(
        'hermione',
        c.route === 'testimony'
          ? '听证那天，伊芙念过一个盐工的名字。他今天捎来木尺，上面两道潮痕都比闸台高。'
          : '密令背面盖过盐湾的旧章。我去查那间泵房，发现值班簿干干净净，墙上的潮痕却快淹过窗了。',
      ),
      l('liang', '旧图把两道回水沟画成了一条，是我签的字。水涨得比信快，我同你们下闸。'),
      l(
        'hermione',
        '两道闸的锁匙都在守卫手上。守卫退去，我就能隔两格读尺校准，其他人得靠到闸边。两道闸都复位，水才能退。',
      ),
      ...(c.difficulty === 'standard'
        ? [
            l(
              'liang',
              '首闸一动，桥口就会来人。最后校准的那位记得带上水压表，回西岸 B5 找工班交表。若有人倒下，离他最近的伙伴接手。',
            ),
          ]
        : []),
      l('lan', '工班和医队里只能带一班。听我的号令，先把正在干活的人护住。'),
    ];
  if (c.stage === 'kilnIntro')
    return [
      l(
        'eve',
        '水退后我挨家换过绷带。今晚病舍要热水，泵房的工人也守了一夜，谁先用这炉汽，都该把原因告诉另一岸。',
      ),
      l(
        'liang',
        c.expedition?.priority === 'ward'
          ? '我去泵房送炭。你们开南阀，至少两轮别让值守的人离开阀台，否则汽会倒回去。'
          : '开北阀后还得让截流监工撤离，否则他能从东井把压力卸掉。两件事可以分头做。',
      ),
      ...(c.difficulty === 'standard'
        ? [
            l(
              'eve',
              '暖炉车停在西岸 B5。站到旁边，每轮能推一次，最多三格。一直护送到阀台一格内，千万别让车毁在半路。',
            ),
          ]
        : []),
      l('hermione', '调度图留在炉门上。这次，等不到供暖的人也能看见我们签下了什么。'),
      l('lan', '出发。把交班时间也记上，承诺要能追问。'),
    ];
  return c.expedition?.priority === 'ward'
    ? [
        l('eve', '第一壶热水送到病舍时，有个孩子嫌水太烫。她总算有力气挑剔了。'),
        l('liang', '泵房迟开了一班，西堤的工钱照付。我把耽搁的时辰写进了调度簿，留给下一班核对。'),
        l('lan', '那把木尺挂回了学宫。以后每位导师上第一堂课，都先学会读它。'),
      ]
    : [
        l('liang', '北泵赶在冻住以前转了起来。水位落了半尺，两岸的工棚都保住了。'),
        l('eve', '病舍那夜靠干柴撑过去。病床边的人想知道为什么迟，我拿着你们的记录，一间一间说给他们听。'),
        l('lan', '次日两岸在同一张轮班表上签了字。旧图留下的空白，终于有人亲手补上。'),
      ];
}
