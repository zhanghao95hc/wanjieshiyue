import { RECRUITS, COMPANY_HEROES } from './company';
import type { Campaign, CampEvent, DialogueLine, Hero, HeroId, MissionId, PortraitId, Terrain } from './types';
import { channelTile, sceneryBlocked } from './battlefield';

export const COLS = 14;
export const ROWS = 10;
export const HERO_IDS: HeroId[] = ['lan', 'harry', 'zhao', 'natasha', 'nezha', 'brun'];
export const ALL_HERO_IDS: HeroId[] = [...HERO_IDS, 'hermione', 'liang', 'eve', ...RECRUITS];
export const SPRITE_INDEX: Record<PortraitId,number> = {
  ...Object.fromEntries(ALL_HERO_IDS.map((id,i)=>[id,i])) as Record<HeroId,number>,
  bandit:0, archer:1, mage:2, wagon:3,
};
// Body anchors exclude spears, scarves, hair ornaments and atlas padding.
// All human tokens share a 1.25-cell body height and a 0.78-cell foot baseline.
export const TOKEN_ANCHORS: Record<string, { head: number; feet: number; size: number; aspect: number }> = {
  lan: { head: 25, feet: 483, size: 512, aspect: .75 },
  harry: { head: 24, feet: 488, size: 512, aspect: .75 },
  zhao: { head: 4, feet: 496, size: 512, aspect: .75 },
  natasha: { head: 27, feet: 488, size: 512, aspect: .75 },
  nezha: { head: 8, feet: 486, size: 512, aspect: .75 },
  brun: { head: 12, feet: 469, size: 512, aspect: .75 },
  bandit: { head: 12, feet: 606, size: 627, aspect: 1 },
  archer: { head: 12, feet: 608, size: 627, aspect: 1 },
  mage: { head: 6, feet: 608, size: 627, aspect: 1 },
};
export function tokenFrame(id: PortraitId) {
  const a = TOKEN_ANCHORS[id];
  if (!a) return { width: '120%', height: '120%', left: '-10%', bottom: '17%' };
  const height = 1.25 * a.size / (a.feet - a.head), width = height * a.aspect;
  return { width: `${width * 100}%`, height: `${height * 100}%`, left: `${(1 - width) * 50}%`, bottom: `${(0.22 - height * (1 - a.feet / a.size)) * 100}%` };
}
export const HEROES: Record<HeroId, Hero> = {
  ...COMPANY_HEROES,
  hermione: { id:'hermione', name:'赫敏', origin:'诸界学宫 · 核验组', role:'结界校验师', quote:'账页能抄错，水位不会。', bio:'她曾在藏书室替账册做注解。潮水沿着错误的配给记录倒灌后，她带着自己的注解下到泵房，决定亲手校准两座旧闸。可在两格内操作设施。', stats:{hp:28,power:17,skill:16,speed:12,luck:8,def:6,res:15,move:5},weapon:'校验术式',magic:true,range:[1,2],weight:3,accuracy:88,crit:2,signature:{name:'折光屏障',description:'为三格内的伙伴恢复6点生命并赋予4点护盾。',kind:'heal',range:[0,3],bonus:6,effect:'shield',uses:3} },
  liang: { id:'liang', name:'诸葛亮', origin:'赤川 · 调运署', role:'阵图军师', quote:'且慢，把退路留给抬担架的人。',bio:'亲笔签过的粮运图少画了一条排水沟。他携羽扇赴北岸实测，擅长在远处限制敌人移动，为同伴留出作业时间。',stats:{hp:29,power:18,skill:16,speed:9,luck:8,def:7,res:12,move:5},weapon:'风阵',magic:true,range:[2,3],weight:4,accuracy:85,crit:2,signature:{name:'八门止步',description:'2至4格术式攻击，命中后定身至目标下次行动结束。',kind:'damage',range:[2,4],bonus:2,effect:'root',uses:3} },
  eve: { id:'eve',name:'伊芙',origin:'北境 · 渡口医舍',role:'巡岸医师',quote:'把名字写在药袋上，我要亲手交到她手里。',bio:'断桥伤员车上的医师。她记得每家壁炉的距离，也知道供暖迟到一夜意味着什么。北岸开闸后，她背起药箱，加入导师的远征队。',stats:{hp:30,power:14,skill:14,speed:12,luck:12,def:8,res:13,move:6},weapon:'山榉手杖',magic:false,range:[1,1],weight:2,accuracy:90,crit:1,signature:{name:'雪路急诊',description:'恢复三格内一位伙伴或自身18点生命，每战4次。',kind:'heal',range:[0,3],bonus:18,uses:4} },
  lan: { id: 'lan', name: '澜', origin: '维兰 · 原生居民', role: '执契者', quote: '先把眼前的人带回家。', bio: '护运队出身的新任战术导师。能捕捉源锚留下的因果残迹，却无法预知每个人的选择。', stats: { hp: 32, power: 17, skill: 13, speed: 11, luck: 8, def: 10, res: 9, move: 5 }, weapon: '交界短剑', magic: false, range: [1, 1], weight: 4, accuracy: 83, crit: 3, signature: { name: '战术援护', description: '为2格内的伙伴或自己恢复12点生命。可以救治难民车。', kind: 'heal', range: [0, 2], bonus: 12, uses: 3 } },
  harry: { id: 'harry', name: '哈利', origin: '巫师世界', role: '决斗巫师', quote: '这次，我会等你们一起。', bio: '经历大战后迁入维兰的青年巫师。擅长临场反制，正在学习把危险交给整支队伍共同承担。', stats: { hp: 27, power: 19, skill: 14, speed: 12, luck: 10, def: 6, res: 13, move: 5 }, weapon: '冬青木魔杖', magic: true, range: [1, 2], weight: 2, accuracy: 88, crit: 2, signature: { name: '除你武器', description: '1—3格术式攻击，威力+2；缴械使目标在下一敌方阶段不能用武器攻击。术师不受缴械影响。', kind: 'damage', range: [1, 3], bonus: 2, effect: 'disarm', uses: 3 } },
  zhao: { id: 'zhao', name: '赵云', origin: '赤川 · 三国来客', role: '护卫枪兵', quote: '愿护天下所重之人。', bio: '将军与护运教官。他关心命令之后的每一条性命，愿意用自己的位置换取队友的退路。', stats: { hp: 36, power: 21, skill: 15, speed: 12, luck: 6, def: 12, res: 6, move: 6 }, weapon: '银纹长枪', magic: false, range: [1, 1], weight: 6, accuracy: 86, crit: 4, signature: { name: '破阵枪', description: '近战威力+6、命中+10，忽略一半物理防御；命中后破甲4至目标下次行动结束。消耗3耐久，不追击。', kind: 'damage', range: [1, 1], bonus: 6, effect: 'break', uses: 2 } },
  natasha: { id: 'natasha', name: '娜塔莎', origin: '星港 · 漫威来客', role: '潜行特工', quote: '信任，应该允许人说不。', bio: '以联络教官身份加入学宫。她总在寻找未被记录的线索，也总为每次行动准备第二条路线。', stats: { hp: 29, power: 17, skill: 17, speed: 16, luck: 7, def: 8, res: 8, move: 6 }, weapon: '脉冲手弩', magic: false, range: [2, 3], weight: 3, accuracy: 90, crit: 5, signature: { name: '震荡弹', description: '1—3格攻击，威力+2；命中后定身，目标下一次敌方行动不能移动。', kind: 'damage', range: [1, 3], bonus: 2, effect: 'root', uses: 2 } },
  nezha: { id: 'nezha', name: '哪吒', origin: '云台 · 封神传承', role: '火尖先锋', quote: '自己的路，自己闯。', bio: '不肯接受既定命运的特别研修员。风火之力在维兰需要源锚承载，因此更重视出手时机。', stats: { hp: 31, power: 20, skill: 13, speed: 14, luck: 8, def: 8, res: 10, move: 6 }, weapon: '火尖枪', magic: false, range: [1, 1], weight: 4, accuracy: 84, crit: 5, signature: { name: '火尖突', description: '1—2格攻击，威力+4；灼烧使目标在下一次行动后受到3点伤害。', kind: 'damage', range: [1, 2], bonus: 4, effect: 'burn', uses: 2 } },
  brun: { id: 'brun', name: '布伦希尔德', origin: '霜枝 · 北欧传承', role: '守誓女武神', quote: '若结局已定，我偏要问一句为什么。', bio: '来自北境的观察员。她为伤员护送与誓约而战，却拒绝把牺牲视为天经地义。', stats: { hp: 35, power: 19, skill: 12, speed: 9, luck: 6, def: 13, res: 12, move: 5 }, weapon: '符文长矛', magic: false, range: [1, 1], weight: 5, accuracy: 85, crit: 2, signature: { name: '守誓之光', description: '为2格内的伙伴或自己恢复8点生命，赋予4点护盾。可以保护难民车。', kind: 'heal', range: [0, 2], bonus: 8, effect: 'shield', uses: 3 } },
};

export const PORTRAIT_NAMES: Record<PortraitId, string> = {
  ...Object.fromEntries(RECRUITS.map(id => [id, HEROES[id].name])) as Record<typeof RECRUITS[number],string>, lan: '澜', harry: '哈利', zhao: '赵云', natasha: '娜塔莎', nezha: '哪吒', brun: '布伦希尔德', hermione: '赫敏', liang: '诸葛亮', eve: '伊芙', bandit: '截路者', archer: '游弓手', mage: '归零会术师', wagon: '难民车队' };
export const TERRAIN_LABEL: Record<Terrain, string> = { grass: '草地 · 移动消耗1', road: '道路 · 移动消耗1', bridge: '石桥 · 移动消耗1', water: '急流 · 无法通行', wall: '围墙 · 无法通行', stone: '石坪 · 移动消耗1', cover: '掩护 · 双防+2、回避+10，移动消耗1' };
export function terrainAt(mission: MissionId, x: number, y: number): Terrain {
  if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return 'wall';
  if (sceneryBlocked(mission, x, y)) return 'wall';
  const channel = channelTile(mission, x, y);
  if (channel) return channel;
  if (mission === 'beacon') {
    if ([4,8,11].includes(x) && [3,7].includes(y)) return 'cover';
    return 'stone';
  }
  if (mission === 'foundry') {
    if ([3,9,11].includes(x) && [2,6].includes(y)) return 'cover';
    return 'stone';
  }
  if (mission === 'kiln') {
    if ([3,6,9,11].includes(x) && [2,7].includes(y)) return 'cover';
    return y === 4 || y === 5 ? 'road' : 'stone';
  }
  if (mission === 'testimony' && [4, 6].includes(x) && [4, 6].includes(y)) return 'cover';
  if (mission === 'warrant' && [7, 9, 11].includes(x) && [2, 6].includes(y)) return 'cover';
  if (mission !== 'bridge') {
    return 'stone';
  }
  if (y === 4 || y === 5) return 'road';
  if ([1, 2, 11, 12].includes(x) && [1, 2, 6, 7].includes(y)) return 'cover';
  return 'grass';
}

export const MISSION_INFO = {
  foundry: { chapter:'续篇 · 第三章',title:'潮痕工坊',place:'盐湾 · 双闸泵房',objective:'复位北闸与南闸，保全队长',sub:'击退各闸守卫，靠近闸台操作。赫敏可隔两格校验；第4回合巡兵抵达。',image:'/assets/expedition/foundry.webp',limit:11 },
  kiln: { chapter:'续篇 · 第四章',title:'一炉两岸',place:'霜渡 · 分汽站',objective:'接通选定的供暖支线，保全队长',sub:'病舍线需在阀边连续值守两轮；泵房线需击退截流监工。',image:'/assets/expedition/kiln.webp',limit:10 },
  beacon: { chapter:'续篇 · 第五章',title:'归航灯塔',place:'盐湾港 · 引航码头',objective:'点亮南北引灯，在灯塔发出归航信号，保全队长',sub:'奇数轮南北桥涨潮，偶数轮中桥涨潮，点灯可平息同侧潮水。第4回合东岸来援，第5回合结束前可操作绞盘救人。',image:'/assets/expedition/beacon.webp',limit:10 },
  training: { chapter: '序章 · 风起之前', title: '混编演习', place: '诸界学宫 · 训练庭', objective: '击退全部3名演习对手', sub: '持盾对手防御较高，试试破甲、魔法与缴械', image: '/assets/training.webp', limit: 12 },
  testimony: { chapter: '第二章 · 证人席', title: '庭前听证', place: '诸界学宫 · 听证庭', objective: '保护证人车与队长，守过第4次敌方阶段', sub: '也可在援军抵达后提前清场。第3回合东门增援，证人车可以接受援护。', image: '/assets/training.webp', limit: 4 },
  warrant: { chapter: '第二章 · 密令', title: '截下封缄', place: '诸界学宫 · 东门庭院', objective: '限时击退持令信使，保全队长', sub: '信使在东门等候换马。无需清场，回合用尽后密令将被带走。', image: '/assets/training.webp', limit: 5 },
  bridge: { chapter: '第一章 · 断桥来信', title: '断桥来信', place: '赤川粮道 · 交界驿站', objective: '护送至少1辆难民车，并让澜从东岸撤离', sub: '额外目标：救下两辆车 · 关闭调配器 · 取回药箱', image: '/assets/bridge.webp', limit: 18 },
};

export const TRAINING_INTRO: DialogueLine[] = [
  { speaker: 'liang', name: '诸葛亮', text: '交汇历九十年。来自不同世界的人们，已经在这片大陆共同生活了三代。但在同一张地图上，还不等于能成为同一支队伍。' },
  { speaker: 'lan', name: '澜', text: '我是澜，新的混编队战术导师。今天的演习不比谁的传说更响亮——我们只练一件事：让所有人都能回来。' },
  { speaker: 'zhao', name: '赵云', text: '善。由我守住前线。请先选中一名伙伴，再点亮蓝色格移动；确认攻击前，务必看清对方能否反击。' },
  { speaker: 'harry', name: '哈利', text: '我能在两格外施法。如果对手拿着刀，不必站到他面前证明勇气。必要时，我也能先缴掉他的武器。' },
];
export const BRIDGE_INTRO: DialogueLine[] = [
  { speaker: 'hermione', name: '赫敏', text: '交界驿站出事了。难民车队带着一份源锚配给账册，桥东的守军却忽然失去了联络。你们必须把人和账册带回来。' },
  { speaker: 'nezha', name: '哪吒', text: '这趟算我一个！别担心，我知道结界承受不了全力。火尖枪用在该用的地方，照样能开路。' },
  { speaker: 'natasha', name: '娜塔莎', text: '桥东北有个被盗的调配器。它会在第3回合开始脉冲，伤到桥上的所有人。我可以在两格外关闭它。' },
  { speaker: 'brun', name: '布伦希尔德', text: '两辆车，都是我的北境同胞。靠近车队，它们才敢前进；相邻时主动护送，还能让它们多走一段。' },
  { speaker: 'lan', name: '澜', text: '账册由我携带。先保证至少一辆车抵达东岸，再让我走到最东侧的道路选择“完成撤离”。只要还有机会，我就等第二辆。' },
];
export const CAMP_EVENTS: CampEvent[] = [
  { id: 'harry-zhao', location: '食堂', title: '替彼此留一条退路', pair: ['harry', 'zhao'], lines: [
    { speaker: 'harry', name: '哈利', text: '刚才有一瞬间，我又想一个人冲过去。习惯很难改，是不是？' },
    { speaker: 'zhao', name: '赵云', text: '冲阵并非错事。但若只有你知道如何归来，身后的人便只能等。' },
    { speaker: 'harry', name: '哈利', text: '那下次我先发信号。你愿意接应我吗？' },
    { speaker: 'zhao', name: '赵云', text: '自然。也请你在我需要时，做同样的事。' },
  ], choices: ['约定进攻信号：相互命中+8', '演练撤退掩护：相互双防+2'], results: ['羁绊C · 共同信号：二人在2格内命中+8。', '羁绊C · 留守接应：二人在2格内防御与魔防+2。'] },
  { id: 'hermione-liang', location: '藏书室', title: '账册之外的人', pair: ['hermione', 'liang'], lines: [
    { speaker: 'hermione', name: '赫敏', text: '每一份源锚账目都该公开。不然，谁知道自己的村庄是不是被划掉的那一行？' },
    { speaker: 'liang', name: '诸葛亮', text: '若把尚未核实的短缺一并公布，明日的粮仓可能先毁于争抢。公开之后，仍要有人负责粮道。' },
    { speaker: 'hermione', name: '赫敏', text: '那就连同核验方法与调运计划一起公布。我来做第一份注解，你来把它送到。' },
  ], choices: ['共同研制便携防护结界', '整理沿途的药物与补给'], results: ['获得学宫结界：下一战全队最大生命+2。', '获得2份补给，可用于战前整备。'] },
  { id: 'natasha-brun', location: '回廊', title: '可以拒绝的誓言', pair: ['natasha', 'brun'], lines: [
    { speaker: 'brun', name: '布伦希尔德', text: '我已答应护送他们。即使预言里，我会死在那座桥上。' },
    { speaker: 'natasha', name: '娜塔莎', text: '我见过太多被别人写好的使命。你能拒绝吗？' },
    { speaker: 'brun', name: '布伦希尔德', text: '我可以。所以，这次是我的选择。' },
    { speaker: 'natasha', name: '娜塔莎', text: '好。那我负责找第二条路。誓言可以很重，没必要只压在一个人身上。' },
  ], choices: ['核对掩护位置：相互双防+2', '共享观察信号：相互命中+10'], results: ['羁绊C · 相互掩护：二人在2格内防御与魔防+2。', '羁绊C · 联合观察：二人在2格内命中+10。'] },
];

export function endingLines(rescued: number, device: boolean, choices: Record<string, number> = {}, taught: HeroId[] = []): DialogueLine[] {
  return [
    { speaker: 'zhao', name: '赵云', text: rescued === 2 ? '两辆车，都到了。名单上的每个人都在。今日这份战报，可以写得轻一些。' : '还有人没能回来。活下来的人需要药物，也需要有人记得他们失去了谁。' },
    { speaker: 'natasha', name: '娜塔莎', text: device ? '调配器上的权限印记属于中枢。有人不是在偷取源锚，而是在合法地把某些地方的份额改成零。' : '调配器没能带回来。但账册留下了一个问题：北境短缺的源锚，为什么出现在中枢的盈余里？' },
    ...(choices['harry-zhao'] !== undefined ? [
      { speaker: 'harry' as const, name: '哈利', text: choices['harry-zhao'] === 0 ? '我记住了先发信号。冲出去之前，知道有人会回应，感觉很不一样。' : '我原以为留下接应就是让别人冒险。今天才明白，接住退回来的人，也需要勇气。' },
      { speaker: 'zhao' as const, name: '赵云', text: '有约定还不够。下次也请直说你的顾虑，我会听。能一起回来，才值得继续并肩。' },
    ] : []),
    ...(choices['hermione-liang'] !== undefined ? [
      { speaker: 'hermione' as const, name: '赫敏', text: choices['hermione-liang'] === 0 ? '结界保护了出发的人。接下来核验账册，也要保护愿意作证的人；我会先隐去他们的住址。' : '补给先送到伤员手里。公开账目时，我们也公布已经兑现的救助；空泛的承诺帮不了他们。' },
      { speaker: 'liang' as const, name: '诸葛亮', text: '我来写调运与核验的方法。账目需要见光，负责的人也应留下名字。' },
    ] : []),
    ...(choices['natasha-brun'] !== undefined ? [
      { speaker: 'brun' as const, name: '布伦希尔德', text: '回到东岸的孩子叫艾达。她说，下次希望坐车去学宫看雪，不必带着行李逃难。' },
      { speaker: 'natasha' as const, name: '娜塔莎', text: '那就把这件事也记进任务里。她需要的未来，比一张获救名单更长。' },
    ] : []),
    ...(taught.length ? [{ speaker: 'lan' as const, name: '澜', text: '指导结束后，我曾以为自己已经替大家选好了道路。今天你们各自做的决定提醒我：回溯能追回一次失误，不能替人作出选择。' }] : []),
    { speaker: 'harry', name: '哈利', text: '我以为我们只是去护送车队……现在看来，这封信才刚刚送到。' },
    { speaker: 'lan', name: '澜', text: '那就带着名字和证据，一起回学宫。下次做决定时，不能再让账册替人说话。' },
  ];
}


export function bridgeLines(c: Campaign): DialogueLine[] {
  const pulse = 3 + ((c.preparations ?? []).includes('scout') ? 2 : 0);
  return BRIDGE_INTRO.map(l => ({ ...l, text: l.text.replace('第3回合', '第' + pulse + '回合') })).concat([
    { speaker: 'brun', name: '布伦希尔德', text: '伤员车上的医师叫伊芙，北境车里还有孩子艾达。她们托我问一句：到了东岸，还会有人接应吗？' },
    { speaker: 'lan', name: c.name, text: '我负责确认接应。你们把人护过桥；桥东的动静一旦变化，先预警，再调整部署。' },
  ]);
}
