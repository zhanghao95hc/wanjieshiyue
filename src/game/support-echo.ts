import { companyChapter } from './company';
import { displayName } from './finale';
import { letters } from './support-letters';
import { knownStory, pairingKey, supportStories, type SupportStory } from './support-stories';
import type { Campaign, CampaignAction, DialogueLine } from './types';

export const replyChapter = (c: Campaign, story: SupportStory) =>
  Math.min(5, (c.supportChapters?.[story.id] ?? story.chapter) + 1);
const wins = (c: Campaign, story: SupportStory) => c.sharedVictories?.[pairingKey(story.pair)] ?? 0;

export function continuation(c: Campaign, story: SupportStory) {
  const original = c.supportChoices?.[story.id];
  const chapter = companyChapter(c);
  if (original === undefined || chapter < replyChapter(c, story) || !story.pair.every((id) => c.roster[id]))
    return;
  const saved = c.supportReplies?.[story.id];
  const victories = saved?.victories ?? wins(c, story);
  const letter = letters[story.id];
  const lines: SupportStory['lines'] = [
    [1, letter.opening[original]],
    [0, letter.response],
    [1, letter.history[victories ? 1 : 0]],
    [0, letter.question],
  ];
  return {
    lines,
    title: letter.title,
    place: letter.place,
    answers: letter.answers,
    chapter: saved?.chapter ?? chapter,
    victories,
    saved,
    // A first victory while a letter is unfinished changes the conversation.
    progressId: 'letter-' + story.id + (victories ? '-field' : '-camp'),
  };
}

export function replyToSupport(
  c: Campaign,
  action: Extract<CampaignAction, { type: 'SUPPORT_REPLY' }>,
): Campaign {
  if (
    !['camp', 'council', 'expeditionCamp'].includes(c.stage) ||
    (action.choice !== 0 && action.choice !== 1)
  )
    return c;
  const story = knownStory(action.story, Object.keys(c.roster));
  const scene = story && continuation(c, story);
  if (!story || !scene || scene.saved) return c;
  const { chapter, victories, answers, progressId } = scene;
  const answer = answers[action.choice];
  return {
    ...c,
    supportReplies: { ...c.supportReplies, [story.id]: { choice: action.choice, chapter, victories } },
    storyProgress: { ...c.storyProgress, [progressId]: 0 },
    entries: [
      ...c.entries,
      '第' + chapter + '章 · 《' + scene.title + '》' + answer.label + '。' + answer.reply,
    ],
  };
}

function featured(c: Campaign) {
  if (c.expedition?.mission !== 'beacon') return;
  const party = c.expedition.party;
  const deployed = (story: SupportStory) =>
    Number(story.pair.every((id) => c.pair?.includes(id) && party.includes(id)));
  const replied = (story: SupportStory) => Number(!!c.supportReplies?.[story.id]);
  return supportStories
    .filter((story) => c.supportChoices?.[story.id] !== undefined && story.pair.every((id) => c.roster[id]))
    .sort((a, b) => deployed(b) - deployed(a) || replied(b) - replied(a) || wins(c, b) - wins(c, a))[0];
}

function dialogue(c: Campaign, story: SupportStory, index: 0 | 1, text: string): DialogueLine {
  const speaker = story.pair[index];
  return { speaker, name: displayName(c, speaker), text };
}

export function beaconSupportLines(c: Campaign): DialogueLine[] {
  const story = featured(c);
  if (!story) return [];
  const letter = letters[story.id];
  return [
    dialogue(c, story, 0, letter.heat[c.expedition?.priority === 'pump' ? 1 : 0]),
    dialogue(c, story, 1, letter.harbor[c.supportChoices![story.id]!]),
  ];
}

// The ending reads the final battle record. Replaying the earlier letter reads
// the original victory count instead, so a later win never edits a past scene.
export function supportEnding(c: Campaign, story: SupportStory): DialogueLine[] {
  const original = c.supportChoices?.[story.id];
  if (original === undefined || c.result?.mission !== 'beacon' || c.expedition?.mission !== 'beacon')
    return [];
  const letter = letters[story.id];
  const saved = c.supportReplies?.[story.id];
  const missing = c.result.cache ? undefined : letter.unrescued;
  const home = missing?.home ?? letter.home;
  const practice = missing?.practice ?? letter.practice;
  const ending = saved
    ? (missing?.ending[saved.choice] ?? letter.answers[saved.choice].ending)
    : (missing?.unsigned ?? letter.unsigned);
  return [
    dialogue(c, story, 1, home[original] + practice[Math.min(wins(c, story), 2)]),
    dialogue(c, story, 0, letter.warmth[c.expedition.priority === 'pump' ? 1 : 0] + ending),
  ];
}

export function beaconEndingLines(c: Campaign): DialogueLine[] {
  const story = featured(c);
  return story ? supportEnding(c, story) : [];
}
