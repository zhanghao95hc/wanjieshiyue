import { skillSummary, heroUnit } from '../game/battle';
import { heatLegacy } from '../game/beacon-story';
import { CompanyPanel } from './CompanyPanel';
import { useState } from 'react';
import { ArrowRight, BookOpen, Check, Flag, Shield } from 'lucide-react';
import { HEROES, MISSION_INFO } from '../game/data';
import { Story } from './Story';
import { chapterRoster, CORPS, HEAT, fieldStories, drillEffects } from '../game/expedition';
import { displayName } from '../game/finale';
import { trainingBenefit } from '../game/preparation';
import type { Battalion, Campaign, CampaignAction, HeatPriority, HeroId } from '../game/types';
import { Portrait } from './Portrait';
import { CareerSelect } from './CareerSelect';
import { GrowthPreview } from './GrowthPreview';
import './expedition.css';

export function ExpeditionCamp({
  state,
  dispatch,
}: {
  state: Campaign;
  dispatch: (action: CampaignAction) => void;
}) {
  const ex = state.expedition!;
  const beacon = ex.mission === 'beacon';
  const foundry = ex.mission === 'foundry';
  const [tab, setTab] = useState<'编队' | '研修' | '调度'>('编队');
  const [hero, setHero] = useState<HeroId>(beacon ? 'shuodeng' : foundry ? 'hermione' : 'eve');
  const [talk, setTalk] = useState(false);
  const story = fieldStories[ex.mission],
    drill = ex.drills?.[ex.mission],
    storyId = 'drill-' + ex.mission;
  const ids = chapterRoster(state);
  const info = MISSION_INFO[ex.mission];
  const taught = state.taught.includes(hero);
  const student = heroUnit(hero, 0, 0, state);
  const full = ex.party.length === 6;
  if (talk)
    return (
      <div className="exp-conversation">
        <Story
          title={story.title}
          background={beacon ? '/assets/expedition/beacon-camp.webp' : '/assets/expedition/dispatch.webp'}
          lines={story.lines}
          position={state.storyProgress?.[storyId] ?? 0}
          onProgress={(index) => dispatch({ type: 'STORY_PROGRESS', id: storyId, index })}
          choices={['约定指路 · 命中 +8', '互相掩护 · 双防 +2']}
          onChoice={(i) => {
            dispatch({ type: 'FIELD_DRILL', choice: i === 0 ? 'signal' : 'shelter' });
            setTalk(false);
          }}
          onFinish={() => setTalk(false)}
        />
        <button className="event-back" onClick={() => setTalk(false)}>
          返回调度室
        </button>
      </div>
    );
  return (
    <main className="expedition-camp campus-folio" data-mission={ex.mission}>
      <section className="exp-brief">
        <small className="folio-date">
          {info.chapter}　／　{beacon ? '雾港夜航' : '盐湾远征'}
        </small>
        <h1>{info.title}</h1>
        <p>
          {beacon
            ? '雾里有船回了灯。阿芦认出了领港人的暗号，朔灯摊开潮汐表。赶在第五轮结束前拉起绞盘，礁石边的小艇就有救。'
            : foundry
              ? '旧闸台的潮痕已经没过窗沿。赫敏带来了校验尺，诸葛亮展开两岸水路图。两人从今天起随队出战。'
              : '水位退去，夜霜又至。伊芙背上药箱从断桥赶来。分汽站只剩一炉余火，两岸都在等你签下第一张供暖单。'}
        </p>
        <div className="exp-objective">
          <Flag size={18} />
          <div>
            <strong>
              {info.place} · {state.difficulty === 'standard' ? '标准' : '故事'}
            </strong>
            <p>
              {beacon
                ? state.difficulty === 'standard'
                  ? '点亮双灯后，派两人分别在绞盘 J6 与灯塔 M6 一格内守过同一敌方阶段，再靠近灯塔发信号。'
                  : '分别点亮南北引灯，再到东岸灯塔发信号。调度页可查潮汐与首灯效果。'
                : foundry
                  ? state.difficulty === 'standard'
                    ? '击退守卫并复位双闸，最后开闸者须带水压表回西岸 B5 交表。首闸开启后，桥口会出现巡兵。'
                    : '击退南北两闸各自的执钥守卫，再派人到闸台复位。'
                  : HEAT[ex.priority].task +
                    (state.difficulty === 'standard'
                      ? '另须从 B5 护送暖炉车至阀门一格内。每轮可推一次，车毁即败。'
                      : '')}
            </p>
          </div>
        </div>
        <div className="exp-talk">
          <span className="event-portraits">{story.pair.map(id => <Portrait key={id} id={id} face />)}</span>
          <small>{story.pair.map((id) => displayName(state, id)).join(' × ')}</small>
          <button className="button ghost" disabled={!!drill} onClick={() => setTalk(true)}>
            {drill ? drillEffects[drill] : '营地交谈 · ' + story.title}
            {drill ? <Check size={16}/> : <ArrowRight size={16}/>}
          </button>
        </div>
      </section>
      <section className="exp-dossier paper-panel">
        <header>
          <small>{beacon ? '灯塔海图室' : '盐湾调度室'}</small>
          <h2>出征准备</h2>
        </header>
        <div className="exp-tabs" aria-label="筹备项目">
          {([['编队', Shield], ['研修', BookOpen], ['调度', Flag]] as const).map(([t, Icon]) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              <Icon size={16}/>{t}
            </button>
          ))}
        </div>
        {tab === '编队' && <CompanyPanel state={state} dispatch={dispatch} />}
        {tab === '研修' && (
          <section>
            <h3>
              现场指导 <small>{ex.lesson ? '已使用' : '剩余 1 次'}</small>
            </h3>
            <label className="exp-student">
              指导对象
              <select value={hero} onChange={(e) => setHero(e.target.value as HeroId)}>
                {([true, false] as const).map((trained) => (
                  <optgroup key={String(trained)} label={trained ? '已受训 · 选择转职' : '未受训 · 选择指导'}>
                    {ids
                      .filter((id) => state.taught.includes(id) === trained)
                      .map((id) => (
                        <option key={id} value={id}>
                          {displayName(state, id)}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <div className="exp-profile">
              <Portrait id={hero} face />
              <p>
                <strong>{HEROES[hero].signature.name}</strong>
                {skillSummary(student)} ×{student.maxSkills}
              </p>
            </div>
            <GrowthPreview state={state} hero={hero} />
            {taught ? (
              <CareerSelect state={state} hero={hero} dispatch={dispatch} />
            ) : (
              <div className="exp-options">
                {(['attack', 'guard'] as const).map((f) => (
                  <button
                    key={f}
                    disabled={!!ex.lesson}
                    onClick={() => dispatch({ type: 'FIELD_LESSON', hero, focus: f })}
                  >
                    <strong>{f === 'attack' ? '进攻研修' : '守护研修'}</strong>
                    <small>{trainingBenefit(hero, f)}</small>
                  </button>
                ))}
              </div>
            )}
            {!taught && <p>已受训伙伴可随时在本页转职。达到 Lv.3 可晋升高级职业，不占指导名额。</p>}
            {ex.lesson && (
              <p role="status">{displayName(state, ex.lesson)}已完成本章指导。研修记录可在日志中回看。</p>
            )}
          </section>
        )}
        {tab === '调度' && (
          <section>
            <h3>
              随行战团 <small>每战共用 2 次号令</small>
            </h3>
            <div className="exp-options">
              {(Object.keys(CORPS) as Battalion[]).map((c) => (
                <button
                  key={c}
                  aria-pressed={ex.corps === c}
                  onClick={() => dispatch({ type: 'ASSIGN_CORPS', corps: c })}
                >
                  <strong>{CORPS[c].name}</strong>
                  <small>{CORPS[c].effect}</small>
                </button>
              ))}
            </div>
            {beacon && (
              <div className="harbor-brief">
                <h3>第四章 · {HEAT[ex.priority].name}</h3>
                <p>{heatLegacy[ex.priority]}</p>
                <h3>
                  潮汐表 <small>每轮敌方行动后</small>
                </h3>
                <p>
                  奇数轮南北桥涨潮，偶数轮中桥涨潮。潮伤 5
                  点，先扣护盾。医护只救治存活者。点灯后同侧桥永久安全。
                </p>
                <p>
                  <b>北灯先亮</b>　全队护盾补至至少 6 点
                </p>
                <p>
                  <b>南灯先亮</b>　全队恢复 8 点生命
                </p>
              </div>
            )}
            {ex.mission === 'kiln' && (
              <>
                <h3>供暖次序</h3>
                <div className="exp-options">
                  {(Object.keys(HEAT) as HeatPriority[]).map((h) => (
                    <button
                      key={h}
                      aria-pressed={ex.priority === h}
                      onClick={() => dispatch({ type: 'HEAT_PRIORITY', priority: h })}
                    >
                      <strong>{HEAT[h].name}</strong>
                      <small>{HEAT[h].task}</small>
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        )}
        <footer>
          <div>
            <strong>
              {CORPS[ex.corps].name}
              {!foundry && ' · ' + HEAT[ex.priority].name}
            </strong>
            <small>{full ? '六名伙伴就位' : '还需选择 ' + (6 - ex.party.length) + ' 名伙伴'}</small>
          </div>
          <button className="button primary" disabled={!full} onClick={() => dispatch({ type: 'MARCH' })}>
            整队出发 <ArrowRight size={17} />
          </button>
        </footer>
      </section>
    </main>
  );
}
