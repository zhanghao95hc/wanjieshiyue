import type { Campaign, DialogueLine, FinalMission, HeroId } from './types';
import { HEROES } from './data';

export { CAREERS } from './careers';

export const ROUTES: Record<FinalMission, { name: string; speaker: string; pitch: string; objective: string }> = {
  testimony: { name: '公开听证', speaker: '布伦希尔德', pitch: '“伊芙不肯交出名字，除非她能当着大家的面，亲口把那一页念完。”', objective: '守住证人车四回合。援军会从东门赶来。' },
  warrant: { name: '拦截密令', speaker: '娜塔莎', pitch: '“账册改过三次，每次都有同一个签收人。今天那个人要出东门，我想赶在他换马前问个明白。”', objective: '限时击退持令信使。其余守军可以绕开。' },
};

export const FINAL_BONDS = {
  'harry-zhao': { title: '第三声哨响', text: '赵云把短哨还给哈利。两声是冲锋，第三声是谁都可以吹的撤退令。两人重新走了一遍桥上的退路。' },
  'natasha-brun': { title: '写给艾达的回信', text: '布伦希尔德在回信上画了学宫的门。娜塔莎添了一条绕开岗亭的小路，把备用钥匙也封进信里。' },
};

export function displayName(c: Campaign, id: HeroId) { return id === 'lan' ? c.name : HEROES[id].name; }

export function finalLines(c: Campaign): DialogueLine[] {
  if (c.route === 'warrant') return [
    { speaker: 'natasha', name: '娜塔莎', text: '东门那匹马，鞍下已经换了三次公文袋。他带的不是副本，是最后一张签收单。' },
    { speaker: 'liang', name: '诸葛亮', text: c.bridgeRecord?.device ? '印记吻合，举令的就是信使。守军撤下了他的护符。' : '账册只能证明短缺。信使身上还有护符，留一位伙伴接应先手。' },
    { speaker: 'lan', name: c.name, text: '只取密令，别把时间耗在每一道岗哨上。我会带大家回来。' },
  ];
  return [
    { speaker: 'brun', name: '布伦希尔德', text: '伊芙坐在庭院中间那辆车里。她手上沾着药水，连翻页都难，却坚持自己念名单。' },
    { speaker: 'zhao', name: '赵云', text: c.bridgeRecord?.rescued === 2 ? '两辆车的车夫都来了。他们给证人车加了护板，我替他们守东边。' : '护板不够，我来守车。能疗伤的伙伴请留在她身边。' },
    { speaker: 'lan', name: c.name, text: '四遍钟声，她就能念完。东门第三遍开门，留意后手。' },
  ];
}

export function epilogueLines(c: Campaign): DialogueLine[] {
  const publicHearing = c.route === 'testimony';
  return [
    { speaker: publicHearing ? 'brun' : 'natasha', name: publicHearing ? '布伦希尔德' : '娜塔莎', text: publicHearing ? '最后一个名字念出来，庭外有人答了一声“在”。伊芙合上账册。往后改动配额，必须让村里的人看过。' : '信使把封缄交到了议事桌上。扣住粮道的人签了名，这一回，他没法再把责任推给一本账。' },
    { speaker: 'liang', name: '诸葛亮', text: publicHearing ? '第一批补给先行。听证让每个人都能说话，但核对这些名字，我们还得逐村走一遍。' : '仓门今晚就开。先让车队回村，三日内把密令抄件送去各地，免得调查只换来另一道密令。' },
    { speaker: 'lan', name: c.name, text: c.bridgeRecord?.rescued === 2 ? '结案那天，两位车夫把学宫的出勤簿签在了同一行。这是我收到过最好的战报。' : '结案那天，我在出勤簿上留了一行空白。下一次备课，我会从那个没能回来的人讲起。' },
  ];
}
