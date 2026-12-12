import type { BattleCore, Campaign, Duo, Unit } from './types';

export const pairingKey = ([a, b]: Duo) => [a, b].sort().join('/');

type Check = (battle: BattleCore, a: Unit, b: Unit) => boolean;
function effect(condition: string, hit: number, defense: number, active: Check) {
  const bonus = [hit && '命中 +' + hit, defense && '双防 +' + defense].filter(Boolean).join('、');
  return { text: condition + '，双方' + bonus, hit, defense, active };
}
const gap = (a: Unit, b: Unit) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const effects = {
  together: effect('相邻时', 0, 2, (_, a, b) => gap(a, b) === 1),
  apart: effect('恰好相距两格时', 10, 0, (_, a, b) => gap(a, b) === 2),
  aligned: effect('同排或同列时', 7, 0, (_, a, b) => a.x === b.x || a.y === b.y),
  diagonal: effect('斜向相邻时', 8, 1, (_, a, b) => a.x !== b.x && a.y !== b.y),
  escort: effect('任一人距护送车两格内时', 6, 2, (battle, a, b) =>
    battle.units.some(
      (u) => u.side === 'neutral' && u.hp > 0 && !u.escaped && Math.min(gap(a, u), gap(b, u)) <= 2,
    ),
  ),
  opening: effect('第 1 至 3 回合', 5, 1, (b) => b.turn <= 3),
  relief: effect('第 4 回合起', 6, 2, (b) => b.turn >= 4),
};

type Response = {
  label: string;
  effect: keyof typeof effects;
  /** Index in the story's cast, followed by the reply. */
  reply: [0 | 1, string];
  echo: string;
};
export type SupportStory = {
  id: string;
  title: string;
  place: string;
  pair: Duo;
  chapter: number;
  lines: [0 | 1, string][];
  answers: [Response, Response];
};

export const supportStories: SupportStory[] = [
  {
    id: 'towline',
    title: '绳尾的红布',
    place: '维兰渡口',
    pair: ['lan', 'alu'],
    chapter: 1,
    lines: [
      [0, '阿芦，你的船费收两趟。账上却只有一趟客人。'],
      [1, '另一趟是空船回去。每回开船，总有人追到岸边，喊自己落了件东西。'],
      [0, '这回落了什么？'],
      [1, '一个姑娘。她哥背着娘上船，以为妹妹在我那条船上。我赶回去，才看见她拿红头巾系着绳尾。'],
      [1, '我把红布洗干净了。下回人声听不清，咱们就认它。队长，你站哪头？'],
    ],
    answers: [
      {
        label: '我站你身边，一起数人',
        effect: 'together',
        reply: [1, '好。你数上船的，我数下船的。差一个，谁也不许解缆。'],
        echo: '阿芦递来一小截红布。两人各数一遍，人齐了才解缆。',
      },
      {
        label: '我接远处的绳尾',
        effect: 'apart',
        reply: [1, '那我认准你手里那点红。岸再远，绳一紧，我就知道还有人等我。'],
        echo: '岸上红布一扬，阿芦把空船划了回去。回程多了两位客人。',
      },
    ],
  },
  {
    id: 'blanket',
    title: '空着的半张毯子',
    place: '伤员车旁',
    pair: ['zhao', 'eir'],
    chapter: 1,
    lines: [
      [0, '这半张毯子给我吧。车下还有个发抖的少年。'],
      [1, '问过了。他说他要守着车轮。你再问，他就躲。'],
      [0, '他替我看了一路车轴。许是觉得上了车，就不算护卫了。'],
      [1, '难怪。昨夜有人手上裹着三层布，愣说自己只是在替我试绷带。'],
      [0, '……是云的过错。我坐下来，他也许就肯过来。你替我们选个地方吧。'],
    ],
    answers: [
      {
        label: '在车边留个轮值座',
        effect: 'escort',
        reply: [1, '车上添一条规矩。护卫每人都得坐一程。头一个，赵将军。'],
        echo: '轮值簿上，少年紧挨着赵云签了名。埃尔把毯子往两边又掖了掖。',
      },
      {
        label: '并肩坐下，一人分一半',
        effect: 'together',
        reply: [0, '我把发抖的那只手露在外面。让他瞧见，将军也会冷。'],
        echo: '回营时赵云的手又在发抖。少年什么也没问，把自己的半张毯子递了过去。',
      },
    ],
  },
  {
    id: 'kite',
    title: '风筝替谁看路',
    place: '学宫西墙',
    pair: ['huang', 'skadi'],
    chapter: 2,
    lines: [
      [1, '老先生，别动。我在等你肩上那只鸟飞走。'],
      [0, '那是纸糊的。街坊把风筝挂在墙头，老夫替他们取了下来。'],
      [1, '纸上都是小孔。这里，恰好连成一条从仓库到渡口的路。'],
      [0, '扎纸鸟的孩子眼睛看不清。他说，顺着小孔摸下去，就能送父亲回家。'],
      [1, '屋顶有雾时，我也得摸着走。往后咱俩上高处，各看哪一边？'],
    ],
    answers: [
      {
        label: '分站街角，各看一个盲区',
        effect: 'diagonal',
        reply: [0, '你看屋脊，我看墙根。小孩子举着纸鸟，总得有个人低头找他。'],
        echo: '斯卡蒂在街角举起纸鸟。黄忠从另一头招手，孩子隔着雾也找到了他们。',
      },
      {
        label: '沿同一条街，前后照看',
        effect: 'aligned',
        reply: [1, '你在前头领路，偶尔回个头。我想试一回，跟着别人走完这条街。'],
        echo: '黄忠走几步便回一次头。到渡口时，斯卡蒂已经能闭眼说出每家店的名字。',
      },
    ],
  },
  {
    id: 'bell',
    title: '铃声停下以后',
    place: '盐湾药铺',
    pair: ['lingcao', 'tyr'],
    chapter: 3,
    lines: [
      [0, '提尔，帮我个忙。听见这只小铃响，你就把这包药交给我。'],
      [1, '我听见了。你怎么不伸手？'],
      [0, '刚才是我在门前摇铃。等我进了泵房，你试试还能不能听见。'],
      [1, '……你已经摇过了？'],
      [0, '摇了三次。上回没人来，我自己提了两桶水，回去才发觉药箱落在原地。咱们换个交班的记号吧。'],
    ],
    answers: [
      {
        label: '开工先把药分到各人手里',
        effect: 'opening',
        reply: [1, '把我的也算上。我守第一班，你得让我知道该敲谁的门。'],
        echo: '开工的第一阵汽笛响起时，铃草的药箱已经空了。提尔按人头一包也没分错。',
      },
      {
        label: '约好第三遍汽笛后接班',
        effect: 'relief',
        reply: [0, '那第三遍响完，我就放心坐下来。给你留一桶热水，给自己留一杯茶。'],
        echo: '第三遍汽笛散了。提尔拎走两只水桶，铃草总算趁热喝完了一整杯茶。',
      },
    ],
  },
  {
    id: 'map',
    title: '折起来的水路图',
    place: '工坊长案',
    pair: ['liang', 'sun'],
    chapter: 3,
    lines: [
      [1, '先生，你把我的船画成了一条短线。'],
      [0, '这图要折进掌心。再画上船篷，旁边那条小渠就看不清了。'],
      [1, '我小时候老把船划到这儿。船篷一放，钻过桥洞，连我兄长都追不着。'],
      [0, '图上明明写着死水。原来修图的人只在涨潮时来过。'],
      [1, '等水退下去，我带你看。只一张图，我们怎么分？'],
    ],
    answers: [
      {
        label: '各执一角，隔岸对图',
        effect: 'apart',
        reply: [0, '我留南边，你拿北边。图上的短线也请你亲手补完。'],
        echo: '诸葛亮把两角合起。那条小渠尽头，孙尚香添了一艘满篷的小船。',
      },
      {
        label: '沿一条水道轮流领路',
        effect: 'aligned',
        reply: [1, '上游你带路，下游我来。经过桥洞记得低头，先生的帽子可太高了。'],
        echo: '回程时孙尚香撑篙，诸葛亮把帽子放在膝头，细细量完了整条水道。',
      },
    ],
  },
  {
    id: 'number',
    title: '第十三扇窗',
    place: '霜渡候诊室',
    pair: ['eve', 'shuodeng'],
    chapter: 4,
    lines: [
      [0, '你昨夜报了十三盏灯。病舍只有十二扇窗。'],
      [1, '多的那盏在河里。一个老船工把灯挂在船头，说是替他女儿排队。'],
      [0, '他女儿住哪一间？我把药送过去。'],
      [1, '她在泵房值夜。等他看见病舍的灯逐盏亮起，就知道该给她送夜饭了。'],
      [0, '原来岸上岸下都有人等信。今晚轮到咱俩点灯，怎么叫他看得明白？'],
    ],
    answers: [
      {
        label: '先亮头三盏，报个平安',
        effect: 'opening',
        reply: [1, '三盏一起亮，他就知道两岸都有人照看。我去找三只干净的灯罩。'],
        echo: '三点灯火映在水里。老船工把饭盒拎上岸，给值夜的两个人也各捎了一个馒头。',
      },
      {
        label: '留一盏，等末班人回来',
        effect: 'relief',
        reply: [0, '那盏灯放在我窗边吧。值夜的人回来，敲一下窗子就有热汤。'],
        echo: '最后一名值夜人敲响窗子时，伊芙的汤还热着。河上那盏灯这才熄掉。',
      },
    ],
  },
];

export function supportStory(pair: readonly unknown[]) {
  return supportStories.find((story) => story.pair.every((id) => pair.includes(id)));
}

export function knownStory(id: string, roster: readonly string[]) {
  return supportStories.find((s) => s.id === id && s.pair.every((hero) => roster.includes(hero)));
}

export function storyChoice(state: Campaign, pair: Duo) {
  const story = supportStory(pair);
  return story && state.supportChoices?.[story.id];
}
export function storyAnswer(pair: Duo, choice?: 0 | 1) {
  const answer = choice === undefined ? undefined : supportStory(pair)?.answers[choice];
  return answer && { ...answer, ...effects[answer.effect] };
}

export const answerEffect = (answer: Response) => effects[answer.effect].text;

export function vowStatus(b: BattleCore) {
  if (!b.partners || b.partners.vow === undefined) return undefined;
  const answer = storyAnswer(b.partners.pair, b.partners.vow);
  if (!answer) return undefined;
  const [a, z] = b.partners.pair.map((hero) =>
    b.units.find((u) => u.hero === hero && u.hp > 0 && !u.escaped),
  );
  const ready = !!a && !!z && gap(a, z) <= 2 && answer.active(b, a, z);
  return { ...answer, ready };
}
