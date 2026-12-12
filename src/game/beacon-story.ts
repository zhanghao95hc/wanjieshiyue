import { HEROES } from './data';
import { beaconEndingLines, beaconSupportLines } from './support-echo';
import type { Campaign, DialogueLine, HeroId } from './types';

function say(speaker: HeroId, text: string): DialogueLine {
  return { speaker, name: HEROES[speaker].name, text };
}

export const beaconDrill = {
  title: '缺了一拍的灯歌',
  pair: ['alu', 'shuodeng'] as [HeroId, HeroId],
  lines: [
    say('alu', '一短、两长，停。你每回都抢这一拍，连我这条破缆绳都听出来了。'),
    say('shuodeng', '小时候我爹在海上，等他的灯闪第三下，心里怕得紧。后来轮到我守夜，总想快一点。'),
    say('alu', '那一拍留给船上的人。他们得有空把灯举起来，告诉你，听见了。'),
    say('shuodeng', '再唱一遍。听见你回我，我该把灯照向前面的航道，还是照着你的身后？'),
  ],
};

export function openBeacon(c: Campaign): Campaign {
  const ex = c.expedition;
  if (c.stage !== 'complete' || c.result?.mission !== 'kiln' || ex?.mission !== 'kiln') return c;
  return {
    ...c,
    stage: 'expeditionCamp',
    battle: null,
    expedition: { ...ex, mission: 'beacon', lesson: undefined },
    entries: [...c.entries, '交班后的第三夜，雾中有船回了灯。朔灯攀上屋脊，听见两声长笛。'],
  };
}

export const heatLegacy = {
  ward: '病舍派来随船医护。每轮结束，我方恢复 3 点生命。',
  pump: '北泵提前分洪。我方在桥上受到的潮水伤害从 5 点降至 2 点。',
};

export function beaconLines(c: Campaign): DialogueLine[] {
  const ward = c.expedition?.priority === 'ward';
  if (c.stage === 'beaconIntro')
    return [
      say('shuodeng', '昨晚我换了三回灯芯。每换一回，雾里就有人照着我的节拍回灯。'),
      say(
        'alu',
        c.route === 'testimony'
          ? '听证会上念的那份失踪名单，我娘排第七。她是领港的，这首灯歌就是她教我的。'
          : '那封密令扣下了最后一班引航船。船上掌灯的是我娘，封港那天她连冬衣都没带。',
      ),
      say(
        'liang',
        ward
          ? '病舍腾出了人手，医护会跟着我们过桥。北泵才开，水还急，看准落潮再走。'
          : '北泵已把洪峰分走大半。桥面上还有暗流，别在湿木板上久留。',
      ),
      ...beaconSupportLines(c),
      say('shuodeng', '守塔人怕船撞上暗礁，封了主灯。咱们先点南北两盏引灯，标出水路，再去塔上发归航信号。'),
      ...(c.difficulty === 'standard'
        ? [
            say(
              'shuodeng',
              '双灯一亮，守塔人会往绞盘赶。绞盘 J6 和塔下 M6 各留一人，离台子别超过一格。一起守过敌方行动，塔上的人才发得出信号。',
            ),
          ]
        : []),
      say('alu', '中桥东头那架绞盘还能用。第五轮潮过去以前赶到，就能把礁石边的小艇也拉回来。'),
      say('lan', '一路找引灯，一路去绞盘。朔灯，等两盏灯都亮了，记得给他们留出回信的那一拍。'),
    ];
  const rescued = !!c.result?.cache;
  return [
    say(
      'shuodeng',
      c.result?.firstLight === 'north'
        ? '北灯先亮，雾里就多了一排挨得紧紧的影子。船员说，他们顺着桥栏上的光找到了避风处。'
        : '南灯先亮，水面像泼了一碗热茶。那条黑船转向的时候，我才发现自己一直攥着灯绳。',
    ),
    say(
      'alu',
      rescued
        ? '绞盘拉上来的第一条艇，船头坐着我娘。她一上岸就嫌我打错了结。你瞧，我的手到现在还在抖。'
        : '大船进港了。领港的小艇没能赶上这班潮。船长给了我半块刻着我娘名字的船牌，说下回退潮再一起去找。',
    ),
    say(
      'eve',
      ward
        ? '病舍的孩子把空药瓶都送来了。点上一截蜡，沿路摆开，正好从码头排到门口。'
        : '北泵的工人把干下来的堤岸清了一遍。他们给每一条进港的船都留了位置。',
    ),
    ...beaconEndingLines(c),
    say(
      'lan',
      rescued
        ? '归航簿第七行，阿芦的母亲自己签了名。下面那一行，她蘸足了墨，把笔递给了女儿。'
        : '归航簿上，第七行仍然空着。我们把值夜的桌子搬到塔下，留了一盏能从海上看见的灯。',
    ),
    say(
      'shuodeng',
      c.expedition?.drills?.beacon === 'shelter'
        ? '今晚我照着你的身后。你去吧，这一拍，我等得住。'
        : c.expedition?.drills?.beacon === 'signal'
          ? '往前看，航道亮了。一短、两长……这回，我等到了你的那一拍。'
          : '一短、两长。停。你听，海那边又有人接着唱了。',
    ),
  ];
}
