import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, LockKeyhole } from 'lucide-react';
import { activeParty } from '../game/expedition';
import { displayName } from '../game/finale';
import { storyFormation } from '../game/partnership';
import { supportStories, answerEffect, type SupportStory } from '../game/support-stories';
import { continuation, replyChapter } from '../game/support-echo';
import type { Campaign, CampaignAction } from '../game/types';
import { Modal } from './Modal';
import { Portrait } from './Portrait';
import './support-stories.css';

type Props = { state: Campaign; dispatch: (action: CampaignAction) => void; onDeploy: () => void };
const backdrop = [
  '',
  'bridge',
  'council',
  'expedition/dispatch',
  'expedition/kiln',
  'expedition/beacon-camp',
];
const joined = (state: Campaign, story: SupportStory) => story.pair.every((id) => !!state.roster[id]);
const landscape = (chapter: number) => `url("/assets/${backdrop[chapter]}.webp")`;

function Chapter({
  state,
  dispatch,
  story,
  back,
  onDeploy,
  following,
  switchPart,
}: Props & { story: SupportStory; back: () => void; following: boolean; switchPart: () => void }) {
  const saved = state.supportChoices?.[story.id];
  const sequel = continuation(state, story);
  const follow = following ? sequel : undefined;
  const scene = follow ?? story;
  const progressId = follow?.progressId ?? 'support-' + story.id;
  const [replay, setReplay] = useState<number | undefined>(follow?.saved ? 0 : undefined);
  const index = Math.min(scene.lines.length - 1, replay ?? state.storyProgress?.[progressId] ?? 0);
  const answer = saved === undefined ? undefined : story.answers[saved];
  const reply = follow?.saved ? follow.answers[follow.saved.choice] : undefined;
  const chosen = follow ? reply : answer;
  const decided = !!chosen && replay === undefined;
  const [who, line] = decided ? (reply ? [1 as const, reply.reply] : answer!.reply) : scene.lines[index];
  const last = index === scene.lines.length - 1;
  const update = (i: number) => {
    if (chosen) setReplay(i);
    else dispatch({ type: 'STORY_PROGRESS', id: progressId, index: i });
  };
  const party = activeParty(state);
  const next = storyFormation(state, story);
  const removed = party.filter((id) => !next.includes(id));
  const alreadyTogether = story.pair.every((id) => state.pair?.includes(id) && party.includes(id));
  return (
    <article className="vow-chapter">
      <div className="vow-nav">
        <button className="text-button" onClick={back}>
          <ArrowLeft size={14} />
          短篇目录
        </button>
        <span className="vow-place">
          <span aria-hidden="true" className="vow-progress">
            {scene.lines.map((_, i) => (
              <i key={i} className={decided || i <= index ? 'read' : ''} />
            ))}
          </span>
          {scene.place}　{decided ? (follow ? '已回信' : '已约定') : index + 1 + ' / ' + scene.lines.length}
        </span>
      </div>
      <div
        className="vow-cast"
        style={{
          backgroundImage: 'linear-gradient(0deg,#19172fbd,transparent 70%), ' + landscape(scene.chapter),
        }}
      >
        {story.pair.map((id, i) => (
          <div className={i === who ? 'speaking' : ''} key={id}>
            <Portrait id={id} variant="dialogue" />
            <strong>{displayName(state, id)}</strong>
          </div>
        ))}
      </div>
      <div className="vow-quote" aria-live="polite">
        {follow && (
          <small className="vow-context">
            第{follow.chapter}章 · {answer?.label} ·{' '}
            {follow.victories ? '协作获胜 ' + follow.victories + ' 场' : '尚无协作胜场'}
          </small>
        )}
        <b>{displayName(state, story.pair[who])}</b>
        <p key={decided ? 'answer' : index}>{line}</p>
      </div>
      {!decided && (
        <>
          {!last || chosen ? (
            <div className="vow-controls">
              <button className="text-button" disabled={!index} onClick={() => update(index - 1)}>
                上一句
              </button>
              <button
                className="button primary support-next"
                onClick={() => (last ? setReplay(undefined) : update(index + 1))}
              >
                {last ? (follow ? '查看回信' : '查看约定') : '继续'}
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <div className="vow-decide">
              <small>
                {follow
                  ? '回信决定这两人在归航后的故事，选定后无法更改。原约定的战斗效果保留。'
                  : '本篇的约定选定后无法更改。需结伴并保持两格以内，选择后仍可自行编队。'}
              </small>
              <div>
                {follow
                  ? follow.answers.map((item, i) => (
                      <button
                        className="vow-follow-choice"
                        key={item.label}
                        onClick={() =>
                          dispatch({ type: 'SUPPORT_REPLY', story: story.id, choice: i === 0 ? 0 : 1 })
                        }
                      >
                        {item.label}
                      </button>
                    ))
                  : story.answers.map((item, i) => (
                      <button
                        key={item.label}
                        onClick={() =>
                          dispatch({ type: 'SUPPORT_CHOICE', story: story.id, choice: i === 0 ? 0 : 1 })
                        }
                      >
                        <strong>{item.label}</strong>
                        <small>{answerEffect(item)}</small>
                        {item.effect === 'escort' && <small>仅断桥护送与公开听证有车队</small>}
                      </button>
                    ))}
              </div>
              <button className="text-button" onClick={() => update(index - 1)}>
                上一句
              </button>
            </div>
          )}
        </>
      )}
      {decided && reply && (
        <>
          <div className="vow-details">
            <strong>
              <Check size={15} />
              {reply.label}
            </strong>
            <p>归航后可在「伙伴与羁绊」查看两人的结局。战历增长不会改写这封信。</p>
          </div>
          <div className="vow-controls">
            <button className="text-button" onClick={() => setReplay(0)}>
              回看续篇
            </button>
            <button className="button primary" onClick={switchPart}>
              返回约定与编队
            </button>
          </div>
        </>
      )}
      {decided && answer && !follow && (
        <>
          <div className="vow-details">
            <strong>
              <Check size={15} />
              {answer.label}
            </strong>
            <p>结伴且两格内有效。{answerEffect(answer)}。</p>
            {alreadyTogether ? (
              <p>这对搭档已在阵中，下次出战生效。</p>
            ) : (
              <>
                <p>调整后　{next.map((id) => displayName(state, id)).join(' · ')}</p>
                <small>
                  {removed.length > 0
                    ? removed.map((id) => displayName(state, id)).join('、') + '将轮休。'
                    : ''}
                  确认后替换当前搭档，原来的战历仍会保留。
                </small>
              </>
            )}
          </div>
          {sequel ? (
            <button className="vow-follow" onClick={switchPart}>
              <BookOpen size={15} />
              {sequel.saved ? '回看续篇' : state.storyProgress?.[sequel.progressId] ? '继续阅读' : '阅读续篇'}
              《{sequel.title}》
              <ArrowRight size={15} />
            </button>
          ) : (
            <small className="vow-context">
              第{replyChapter(state, story)}章可读续篇，协作胜场会改变对话。
            </small>
          )}
          <div className="vow-controls">
            <button className="text-button" onClick={() => setReplay(0)}>
              回看对话
            </button>
            <button
              className="button primary support-deploy"
              onClick={() => {
                if (!alreadyTogether) dispatch({ type: 'SUPPORT_DEPLOY', story: story.id });
                onDeploy();
              }}
            >
              {alreadyTogether ? '返回编队' : '结伴并调整队伍'}
              <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
    </article>
  );
}

function Collection({ state, dispatch, onDeploy, close }: Props & { close: () => void }) {
  const [story, setStory] = useState<SupportStory>();
  const [following, setFollowing] = useState(false);
  const scene = story && following ? continuation(state, story) : story;
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [close]);
  return createPortal(
    <Modal wide key={scene?.title} title={scene?.title ?? '支援短篇'} onClose={close}>
      {story ? (
        <Chapter
          state={state}
          dispatch={dispatch}
          onDeploy={onDeploy}
          story={story}
          following={following}
          switchPart={() => setFollowing(!following)}
          back={() => {
            setStory(undefined);
            setFollowing(false);
          }}
        />
      ) : (
        <div className="vow-index">
          <p>
            两人到队即可阅读，无需活动点。约定战术后，下章开启续篇。协作胜利会改变对话，第五章也能补读和回信。
          </p>
          <div className="vow-list">
            {supportStories.map((item) => {
              const ready = joined(state, item);
              const read = state.supportChoices?.[item.id] !== undefined;
              const sequel = continuation(state, item);
              const progress = state.storyProgress?.['support-' + item.id] ?? 0;
              return (
                <button key={item.id} disabled={!ready} onClick={() => setStory(item)}>
                  <div className="vow-faces" style={{ backgroundImage: landscape(item.chapter) }}>
                    {item.pair.map((id) => (
                      <Portrait id={id} variant="dialogue" key={id} />
                    ))}
                  </div>
                  <div>
                    <small>
                      {!ready ? (
                        <>
                          <LockKeyhole size={12} />第{item.chapter}章解锁
                        </>
                      ) : sequel ? (
                        sequel.saved ? (
                          '已回信 · 可回看'
                        ) : (
                          <b>新续篇 · 待回信</b>
                        )
                      ) : read ? (
                        '已约定 · 第' + replyChapter(state, item) + '章续篇'
                      ) : progress ? (
                        '接续上次对话'
                      ) : (
                        '可阅读'
                      )}
                    </small>
                    <h3>{item.title}</h3>
                    <span>{item.pair.map((id) => displayName(state, id)).join(' × ')}</span>
                  </div>
                  {ready && <ArrowRight size={16} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Modal>,
    document.body,
  );
}

export function SupportStories(props: Props) {
  const [open, setOpen] = useState(false);
  const unread = supportStories.filter(
    (story) =>
      joined(props.state, story) &&
      (props.state.supportChoices?.[story.id] === undefined ||
        (!!continuation(props.state, story) && !props.state.supportReplies?.[story.id])),
  ).length;
  const close = () => setOpen(false);
  return (
    <>
      <button className="support-link" onClick={() => setOpen(true)}>
        <BookOpen size={15} />
        支援短篇{unread > 0 && <b>{unread}</b>}
      </button>
      {open && (
        <Collection
          {...props}
          close={close}
          onDeploy={() => {
            close();
            props.onDeploy();
          }}
        />
      )}
    </>
  );
}
