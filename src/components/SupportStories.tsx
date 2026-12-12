import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, LockKeyhole } from 'lucide-react';
import { activeParty } from '../game/expedition';
import { displayName } from '../game/finale';
import { storyFormation } from '../game/partnership';
import { supportStories, answerEffect, type SupportStory } from '../game/support-stories';
import type { Campaign, CampaignAction } from '../game/types';
import { Modal } from './Modal';
import { Portrait } from './Portrait';
import './support-stories.css';

type Props = { state: Campaign; dispatch: (action: CampaignAction) => void; onDeploy: () => void };
const backdrop = ['', 'bridge', 'council', 'expedition/dispatch', 'expedition/kiln'];
const joined = (state: Campaign, story: SupportStory) => story.pair.every((id) => !!state.roster[id]);

function Chapter({
  state,
  dispatch,
  story,
  back,
  onDeploy,
}: Props & { story: SupportStory; back: () => void }) {
  const saved = state.supportChoices?.[story.id];
  const progressId = 'support-' + story.id;
  const [replay, setReplay] = useState<number>();
  const index = Math.min(story.lines.length - 1, replay ?? state.storyProgress?.[progressId] ?? 0);
  const answer = saved === undefined ? undefined : story.answers[saved];
  const decided = !!answer && replay === undefined;
  const [who, line] = decided ? answer.reply : story.lines[index];
  const last = index === story.lines.length - 1;
  const update = (i: number) => {
    if (answer) setReplay(i);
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
        <span>
          {story.place}　{decided ? '已约定' : index + 1 + ' / ' + story.lines.length}
        </span>
      </div>
      <div
        className="vow-cast"
        style={{
          backgroundImage:
            'linear-gradient(0deg,#182a3990,transparent 65%), url("/assets/' +
            backdrop[story.chapter] +
            '.webp")',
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
        <b>{displayName(state, story.pair[who])}</b>
        <p>{line}</p>
      </div>
      {!decided && (
        <>
          {!last || answer ? (
            <div className="vow-controls">
              <button className="text-button" disabled={!index} onClick={() => update(index - 1)}>
                上一句
              </button>
              <button
                className="button primary support-next"
                onClick={() => (last ? setReplay(undefined) : update(index + 1))}
              >
                {last ? '查看约定' : '继续'}
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <div className="vow-decide">
              <small>本篇的约定选定后无法更改。需结伴并保持两格以内，选择后仍可自行编队。</small>
              <div>
                {story.answers.map((item, i) => (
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
      {decided && (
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
    <Modal wide title={story?.title ?? '支援短篇'} onClose={close}>
      {story ? (
        <Chapter
          key={story.id}
          state={state}
          dispatch={dispatch}
          onDeploy={onDeploy}
          story={story}
          back={() => setStory(undefined)}
        />
      ) : (
        <div className="vow-index">
          <p>两人到队即可阅读，无需活动点。选择约定后，让他们结伴出战，在两格内按约配合。</p>
          <div className="vow-list">
            {supportStories.map((item) => {
              const ready = joined(state, item);
              const read = state.supportChoices?.[item.id] !== undefined;
              const progress = state.storyProgress?.['support-' + item.id] ?? 0;
              return (
                <button key={item.id} disabled={!ready} onClick={() => setStory(item)}>
                  <div className="vow-faces">
                    {item.pair.map((id) => (
                      <Portrait id={id} face key={id} />
                    ))}
                  </div>
                  <div>
                    <small>
                      {!ready ? (
                        <>
                          <LockKeyhole size={12} />第{item.chapter}章解锁
                        </>
                      ) : read ? (
                        '已约定 · 可回看'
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
    (story) => joined(props.state, story) && props.state.supportChoices?.[story.id] === undefined,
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
