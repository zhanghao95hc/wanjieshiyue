import { useState } from 'react';
import { CompanyPanel } from './CompanyPanel';
import { activeParty } from '../game/expedition';
import { prepareTeam, partnership, partnerNearby } from '../game/partnership';
import { displayName } from '../game/finale';
import { alive, available, wagonStatus } from '../game/battle';
import { MISSION_INFO } from '../game/data';
import { storyAnswer, storyChoice, supportStories, supportStory, vowStatus } from '../game/support-stories';
import { continuation, replyChapter, supportEnding } from '../game/support-echo';
import type { Battle, Campaign, CampaignAction, HeroId, Unit } from '../game/types';

export function Regroup({ state, onConfirm }: { state: Campaign; onConfirm: (a: CampaignAction) => void }) {
  const [draft, setDraft] = useState<Campaign>(() => ({
    ...state,
    stage: state.expedition ? 'expeditionCamp' : state.route ? 'council' : 'camp',
    battle: null,
  }));
  const dispatch = (action: CampaignAction) => {
    if (action.type === 'FIELD_SWAP' || action.type === 'PAIR') setDraft((c) => prepareTeam(c, action));
  };
  return (
    <div className="regroup">
      <CompanyPanel state={draft} dispatch={dispatch} regroup />
      <button
        className="button full"
        onClick={() => onConfirm({ type: 'REGROUP', party: activeParty(draft), pair: draft.pair })}
      >
        从第 1 回合重新出战
      </button>
    </div>
  );
}
export function PairReport({ state }: { state: Campaign }) {
  const team = state.battle?.partners;
  if (!team?.cooperated) return null;
  const record = partnership(state, team.pair);
  const vow = storyAnswer(team.pair, team.vow);
  const story = vow && supportStory(team.pair);
  const letter = story && continuation(state, story);
  return (
    <>
      <p>
        {team.pair.map((id) => displayName(state, id)).join(' × ')}　{record.name} · 协作获胜{' '}
        {record.victories} 场
      </p>
      {vow && record.victories === 1 && state.result?.mission !== 'beacon' && (
        <p className="vow-echo">{vow.echo}</p>
      )}
      {story && state.result?.mission === 'beacon' && (
        <p className="vow-echo">归航后可在「伙伴与羁绊」的支援手记中回看《{story.title}》的结局。</p>
      )}
      {story && state.result?.mission !== 'beacon' && (
        <p className="vow-echo">
          {letter?.saved
            ? '《' + letter.title + '》的回信已寄出，归航后见分晓。'
            : '这次协作将写进《' + story.title + '》的续篇。下次备战时，打开「支援短篇」阅读。'}
        </p>
      )}
    </>
  );
}
export function SupportHistory({ state }: { state: Campaign }) {
  const stories = supportStories.filter((story) => state.supportChoices?.[story.id] !== undefined);
  if (!stories.length) return null;
  return (
    <section className="vow-archive">
      <h3>支援手记</h3>
      {stories.map((story) => {
        const answer = story.answers[state.supportChoices![story.id]!];
        const names = story.pair.map((id) => displayName(state, id));
        const letter = continuation(state, story);
        const reply = letter?.saved && letter.answers[letter.saved.choice];
        const ending = state.stage === 'complete' ? supportEnding(state, story) : [];
        return (
          <details key={story.id}>
            <summary tabIndex={0}>
              {names.join(' × ')} · {ending.length ? '归航后' : reply ? '已回信' : '已约定'}
            </summary>
            <h4>《{story.title}》</h4>
            {story.lines.map(([who, line], index) => (
              <p key={index}>
                <strong>{names[who]}</strong>　{line}
              </p>
            ))}
            <p className="vow-history">{answer.label}</p>
            <p>
              <strong>{names[answer.reply[0]]}</strong>　{answer.reply[1]}
            </p>
            {reply && letter ? (
              <>
                <h4>
                  《{letter.title}》 · 第{letter.chapter}章 · 当时协作 {letter.victories} 胜
                </h4>
                {letter.lines.map(([who, line], index) => (
                  <p key={index}>
                    <strong>{names[who]}</strong>　{line}
                  </p>
                ))}
                <p className="vow-history">{reply.label}</p>
                <p>
                  <strong>{names[1]}</strong>　{reply.reply}
                </p>
              </>
            ) : (
              !ending.length &&
              state.result?.mission !== 'beacon' && (
                <p className="vow-history">
                  {letter ? '续篇尚未回信。' : '第' + replyChapter(state, story) + '章开启续篇。'}
                  可在备战时打开「支援短篇」阅读。
                </p>
              )
            )}
            {ending.length > 0 && (
              <div className="vow-ending">
                <h4>盐湾港 · 归航后</h4>
                {ending.map((line) => (
                  <p key={line.speaker}>
                    <strong>{line.name}</strong>　{line.text}
                  </p>
                ))}
              </div>
            )}
          </details>
        );
      })}
    </section>
  );
}
export function TeamHistory({ state }: { state: Campaign }) {
  const records = Object.entries(state.sharedVictories ?? {});
  if (!records.length && !Object.keys(state.supportChoices ?? {}).length) return null;
  return (
    <section className="shared-history">
      {records.length > 0 && <h3>共同战历</h3>}
      {records.map(([key, count]) => {
        const pair = key.split('/') as [HeroId, HeroId];
        const rank = partnership(state, pair);
        const choice = storyAnswer(pair, storyChoice(state, pair));
        return (
          <p key={key}>
            {pair.map((id) => displayName(state, id)).join(' × ')}　{rank.name} · {count} 胜　命中 +{rank.hit}{' '}
            / 双防 +{rank.defense}
            {choice && (
              <small className="vow-history">
                {choice.label} · {choice.text}
              </small>
            )}
          </p>
        );
      })}
      <SupportHistory state={state} />
    </section>
  );
}
export function ResumeSummary({ state }: { state: Campaign }) {
  const mission =
    state.battle && state.stage === 'battle'
      ? state.battle.mission
      : (state.expedition?.mission ??
        state.route ??
        (state.stage === 'camp' || state.stage === 'bridgeIntro'
          ? 'bridge'
          : (state.result?.mission ?? 'training')));
  const caption = state.stage === 'council' ? '第二章 · 庭前议事' : MISSION_INFO[mission].title;
  const phase =
    state.stage === 'battle' && state.battle
      ? `第 ${state.battle.turn} 回合 · ${state.battle.status === 'won' ? '胜利' : state.battle.status === 'lost' ? '待重整' : state.battle.phase === 'enemy' ? '敌方阶段' : '我方阶段'}`
      : ['camp', 'council', 'expeditionCamp'].includes(state.stage)
        ? '备战中'
        : state.stage === 'complete'
          ? '章节完成'
          : state.stage === 'report'
            ? '战报'
            : '剧情中';
  return (
    <div className="resume-summary">
      <b>
        {state.name} · {caption}
      </b>
      <span>{phase}</span>
    </div>
  );
}
function label(u: Unit) {
  return u.name + ' ' + String.fromCharCode(65 + u.x) + (u.y + 1);
}
export function PhaseDetail({ battle, opening }: { battle: Battle; opening: Battle }) {
  if (battle.status !== 'playing') return null;
  if (opening.phase === 'enemy') {
    const [now, next] = opening.units
      .filter((u) => u.side === 'enemy')
      .slice(opening.cursor)
      .filter(alive);
    return (
      <span className="order-detail">
        {now ? `行动中　${label(now)}${next ? '　→　下一位 ' + label(next) : '　·　最后一位'}` : '回合结算'}
      </span>
    );
  }
  const pair = battle.partners;
  const vow = vowStatus(battle);
  const first = pair && battle.units.find((u) => u.hero === pair.pair[0]);
  return (
    <>
      <span className="order-detail">{battle.units.filter((u) => available(battle, u)).length} 人待命</span>
      {pair && first && (
        <span>
          {pair.pair.map((id) => battle.units.find((u) => u.hero === id)?.name).join(' × ')} ·{' '}
          {partnerNearby(battle, first) ? '支援中' : '未支援'}
          {vow && (
            <span className="vow-status" title={vow.label + ' · ' + vow.text}>
              {vow.ready ? ' · 约定生效' : ' · 约定待机'}
            </span>
          )}
          {pair.cooperated ? ' · 已协作' : ''}
        </span>
      )}
    </>
  );
}
export function ConvoyStatus({ battle }: { battle: Battle }) {
  return (
    <>
      {battle.units
        .filter((u) => u.side === 'neutral')
        .map((u) => (
          <span key={u.id}>
            {u.name.replace('北境难民车', '北境车')} · {wagonStatus(battle, u)}
          </span>
        ))}
    </>
  );
}
