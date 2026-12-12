import { HEROES } from './data';
import { activeParty, chapterRoster } from './expedition';
import { companyChapter } from './company';
import { growthText } from './growth';
import { answerEffect, knownStory, pairingKey, storyAnswer, type SupportStory } from './support-stories';
import type { BattleCore, Campaign, CampaignAction, Duo, HeroId, Unit } from './types';

export { pairingKey };
export const rankNames = ['初识', '默契', '同心', '生死之交'];
export function partnership(c: Campaign, pair: Duo) {
  const victories = c.sharedVictories?.[pairingKey(pair)] ?? 0;
  const tier = Math.min(3, victories);
  return { victories, tier, name: rankNames[tier], ...partnerBonus(tier) };
}
export function partnerBonus(tier: number) {
  return { hit: tier >= 2 ? 8 : 5, defense: tier === 3 ? 2 : tier >= 1 ? 1 : 0 };
}
export function partnerNearby(b: BattleCore, u: Unit) {
  const pair = b.partners?.pair;
  if (!pair || !u.hero || !pair.includes(u.hero) || u.hp <= 0 || u.escaped) return false;
  const other = b.units.find((p) => p.hero && p.hero !== u.hero && pair.includes(p.hero));
  return !!other && other.hp > 0 && !other.escaped && Math.abs(u.x - other.x) + Math.abs(u.y - other.y) <= 2;
}
export function recordPartnership(c: Campaign, b: BattleCore): Campaign {
  const team = b.partners;
  if (!team?.cooperated || b.status !== 'won') return c;
  const { pair } = team,
    key = pairingKey(pair);
  const names = pair.map((id) => (id === 'lan' ? c.name : HEROES[id].name));
  const count = partnership(c, pair).victories + 1;
  const entry = `${names.join('与')}完成第${count}场协作，关系达到「${rankNames[Math.min(3, count)]}」。`;
  const echo = b.mission === 'beacon' ? undefined : storyAnswer(pair, team.vow)?.echo;
  return {
    ...c,
    sharedVictories: { ...c.sharedVictories, [key]: count },
    entries: [...c.entries, echo && !c.entries.some(line => line.endsWith(echo)) ? entry + echo : entry],
  };
}

// Prefer slots within two tiles of each other on each mission's deployment grid.
// Preview and confirmation both use this arrangement, including partial old rosters.
export function storyFormation(c: Campaign, story: SupportStory) {
  const party = [...activeParty(c)];
  const slots = story.pair[0] === 'lan' ? [0, 1] : [1, c.stage === 'council' ? 5 : 3];
  story.pair.forEach((id, i) => {
    if (id === 'lan') return;
    const origin = party.indexOf(id);
    if (origin < 0 && party.length < 6) party.push(id);
    const from = party.indexOf(id);
    const to = Math.min(slots[i], party.length - 1);
    if (from >= 0) party[from] = party[to];
    party[to] = id;
  });
  return party;
}

export function prepareStory(
  c: Campaign,
  action: Extract<CampaignAction, { type: 'SUPPORT_CHOICE' | 'SUPPORT_DEPLOY' }>,
): Campaign {
  if (!['camp', 'council', 'expeditionCamp'].includes(c.stage)) return c;
  const story = knownStory(action.story, chapterRoster(c));
  if (!story || companyChapter(c) < story.chapter) return c;
  const saved = c.supportChoices?.[story.id];
  if (action.type === 'SUPPORT_CHOICE') {
    if (saved !== undefined || (action.choice !== 0 && action.choice !== 1)) return c;
    const answer = story.answers[action.choice];
    const choiceId = 'support-' + story.id;
    return {
      ...c,
      supportChoices: { ...c.supportChoices, [story.id]: action.choice },
      supportChapters: { ...c.supportChapters, [story.id]: companyChapter(c) },
      entries: [...c.entries, '《' + story.title + '》' + answer.label + '。' + answerEffect(answer) + '。'],
      storyProgress: { ...c.storyProgress, [choiceId]: 0 },
    };
  }
  if (saved === undefined) return c;
  const party = storyFormation(c, story);
  return c.expedition
    ? { ...c, pair: [...story.pair], expedition: { ...c.expedition, party } }
    : { ...c, pair: [...story.pair], lineup: party };
}
export const catchUpCost = 40;
export function coaching(c: Campaign, hero: HeroId) {
  const chapter = companyChapter(c);
  const level = c.roster[hero]?.level;
  const used = c.coachedChapters?.includes(chapter);
  const eligible = Boolean(level && level < chapter && !activeParty(c).includes(hero));
  return { chapter, eligible, used, available: eligible && !used && c.gold >= catchUpCost };
}
export function prepareTeam(
  c: Campaign,
  a: Extract<CampaignAction, { type: 'PAIR' | 'COACH' | 'FIELD_SWAP' }>,
): Campaign {
  if (!['camp', 'council', 'expeditionCamp'].includes(c.stage)) return c;
  const party = activeParty(c);
  if (a.type === 'PAIR') {
    if (
      a.pair &&
      (a.pair.length !== 2 || a.pair[0] === a.pair[1] || !a.pair.every((id) => party.includes(id)))
    )
      return c;
    return { ...c, pair: a.pair };
  }
  if (!chapterRoster(c).includes(a.hero)) return c;
  if (a.type === 'COACH') {
    const { chapter, available } = coaching(c, a.hero);
    if (!available) return c;
    return {
      ...c,
      gold: c.gold - catchUpCost,
      coachedChapters: [...(c.coachedChapters ?? []), chapter],
      roster: { ...c.roster, [a.hero]: { ...c.roster[a.hero], level: chapter } },
      entries: [
        ...c.entries,
        `候补合练 · ${HEROES[a.hero].name}升至 Lv.${chapter}，花费${catchUpCost}通货。${growthText(a.hero,c.roster[a.hero].level,chapter)}。`,
      ],
    };
  }
  if (!Number.isInteger(a.slot) || a.slot < 1 || a.slot >= 6 || a.slot > party.length || a.hero === 'lan')
    return c;
  const existing = party.indexOf(a.hero);
  if (existing === a.slot || (existing >= 0 && a.slot === party.length)) return c;
  const next = [...party];
  if (existing >= 0) next[existing] = party[a.slot];
  next[a.slot] = a.hero;
  return c.expedition ? { ...c, expedition: { ...c.expedition, party: next } } : { ...c, lineup: next };
}
