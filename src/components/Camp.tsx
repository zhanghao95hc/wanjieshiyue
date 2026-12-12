import { CompanyPanel } from './CompanyPanel';
import { activeParty, chapterRoster } from '../game/expedition';
import { useState } from 'react';
import { ArrowRight, BookOpen, Check, Coins, Hammer, Heart, Package, Shield, Sparkles, Swords } from 'lucide-react';
import { CAMP_EVENTS, HEROES, PORTRAIT_NAMES } from '../game/data';
import type { Campaign, CampaignAction, HeroId } from '../game/types';
import { Portrait } from './Portrait';
import { prepared, PREPARATIONS, trainingBenefit } from '../game/preparation';
import { CareerSelect } from './CareerSelect';
import { GrowthPreview } from './GrowthPreview';
import { heroUnit } from '../game/battle';
import type { Preparation } from '../game/types';

export function Camp({ state, dispatch, onEvent, onDepart }: { state: Campaign; dispatch: (a: CampaignAction) => void; onEvent: (id: string) => void; onDepart: () => void }) {
  const [selected, select] = useState<HeroId>('harry'), [tab, setTab] = useState<'teach' | 'workshop' | 'company'>('company');
  const h = HEROES[selected], g = state.roster[selected], taught = state.taught.includes(selected);
  const preview = heroUnit(selected,0,0,state), items = prepared(state);
  return <main className="camp-screen campus-folio">
    <div className="camp-intro"><span className="location-line folio-date">交汇历90年 · 霜叶月 第1周</span><h1>留一个下午，<br />认识彼此。</h1><p>出发之前，还有一些话值得倾听。</p></div>
    <div className="folio-figure" aria-hidden="true"><Portrait id="lan" variant="dialogue"/><span>战术导师　{state.name}</span></div>
    <section className="camp-events paper-panel"><div className="panel-heading"><h2>学宫漫步</h2><span>活动额度 <b>{state.activities}</b> / 3<i className="activity-gems" aria-hidden="true">{[1,2,3].map(n=><i key={n} className={n<=state.activities?'lit':''}/>)}</i></span></div>
      {CAMP_EVENTS.map(e => <button className={`event-row ${state.events.includes(e.id) ? 'event-done' : ''}`} key={e.id} disabled={state.events.includes(e.id) || state.activities <= 0} onClick={() => onEvent(e.id)}>
        <span className="event-portraits"><Portrait id={e.pair[0]} face /><Portrait id={e.pair[1]} face /></span><span><small>{e.location}</small><strong>{e.title}</strong><em>{e.pair.map(id => PORTRAIT_NAMES[id]).join(' · ')}</em></span>{state.events.includes(e.id) ? <Check size={18} /> : <ArrowRight size={18} />}
      </button>)}
      <button className="event-row" disabled={state.fundraised || state.activities <= 0} onClick={() => dispatch({ type: 'FUNDRAISE' })}><span className="event-portraits"><Package size={32} /></span><span><small>驿站联络处</small><strong>{state.fundraised ? '志愿者援助已送达' : '联络志愿者援助'}</strong><em>消耗1活动额度 · 获得30通货、2补给</em></span>{state.fundraised ? <Check size={18} /> : <ArrowRight size={18} />}</button>
      <p className="small-print">每段交流消耗1点活动额度。已建立的羁绊与选择会进入下一场战斗。</p>
    </section>
    <section className="teaching-panel paper-panel">
      <div className="camp-tabs"><button aria-pressed={tab === 'company'} className={tab === 'company' ? 'active' : ''} onClick={() => setTab('company')}><Shield size={16} />伙伴编队</button><button aria-pressed={tab === 'teach'} className={tab === 'teach' ? 'active' : ''} onClick={() => setTab('teach')}><BookOpen size={16} />重点指导</button><button aria-pressed={tab === 'workshop'} className={tab === 'workshop' ? 'active' : ''} onClick={() => setTab('workshop')}><Hammer size={16} />工坊整备</button></div>
      {tab === 'company' ? <CompanyPanel state={state} dispatch={dispatch}/> : tab === 'teach' ? <>
        <div className="teaching-head"><span>指导名额 <b>{state.lessons}</b> / 2</span><small>每人本周接受一次指导</small></div>
        <div className="teaching-portraits">{chapterRoster(state).map(id => <button key={id} aria-label={`指导${id === 'lan' ? state.name : HEROES[id].name}`} className={selected === id ? 'active' : ''} onClick={() => select(id)}><Portrait id={id} face />{state.taught.includes(id) ? <Check size={12} /> : null}</button>)}</div>
        <GrowthPreview state={state} hero={selected}/>
        {taught ? <>
          <p className="teaching-preview" role="status">已完成{g.focus === 'attack' ? '进攻' : '守护'}研修 · {trainingBenefit(selected,g.focus)}</p>
          <CareerSelect state={state} hero={selected} dispatch={dispatch} />
        </> : <>
          <div className="student-heading"><div><h2>{selected === 'lan' ? state.name : h.name}</h2><p>{preview.role} · Lv.{g.level}</p></div><Sparkles size={26} strokeWidth={1} /></div>
          <p className="student-quote">“{h.quote}”</p>
          <div className="focus-options">
            <button className={g.focus === 'attack' ? 'selected' : ''} onClick={() => dispatch({ type: 'FOCUS', hero: selected, focus: 'attack' })}><Swords size={20} /><span><strong>进攻研修</strong><small>{trainingBenefit(selected, 'attack')}</small></span><i /></button>
            <button className={g.focus === 'guard' ? 'selected' : ''} onClick={() => dispatch({ type: 'FOCUS', hero: selected, focus: 'guard' })}><Heart size={20} /><span><strong>守护研修</strong><small>{trainingBenefit(selected, 'guard')}</small></span><i /></button>
          </div>
          <p className="teaching-preview" aria-live="polite">指导前 → 指导后　攻击 {preview.power}{g.focus === 'attack' && ` → ${preview.power + 2}`} · 生命 {preview.maxHp}{g.focus === 'guard' && ` → ${preview.maxHp + 4} · 双防各+1`}</p>
          <button className="button primary full" disabled={state.lessons <= 0} onClick={() => dispatch({ type: 'TEACH', hero: selected })}><BookOpen size={17} />开始重点指导</button>
          <p className="small-print">完成指导即可选择中级职业。第三章起，达到 Lv.3 还可晋升高级职业。</p>
        </>}
      </> : <div className="workshop-content preparation-list"><h2>为这次护送作准备</h2><p>最多选择2项战备，消耗通货和补给，不占交流额度。</p>{(Object.keys(PREPARATIONS) as Preparation[]).map(id => { const item = PREPARATIONS[id], done = items.includes(id); return <article key={id}><h3>{item.name}{done ? ' · 已备妥' : ''}</h3><p>{item.description}</p><div className="cost-line"><Coins size={14} />{item.gold}通货<Package size={14} />{item.supply}补给</div><button className="button full" disabled={done || items.length >= 2 || state.gold < item.gold || state.supply < item.supply} onClick={() => dispatch({ type: 'PREPARE', item: id })}>{done ? '已备妥' : items.length >= 2 ? '战备名额已满' : state.gold < item.gold || state.supply < item.supply ? '资源不足' : `准备${item.name}`}</button></article>; })}<p className="small-print">已准备 {items.length}/2 项。药剂恢复15生命，使用后结束本次行动。</p></div>}
    </section>
    <div className="camp-depart"><div><span>下一任务</span><strong>断桥来信</strong><small>6人出战 · 护送与调查</small></div><button className="button primary" disabled={activeParty(state).length !== 6} onClick={onDepart}>准备出发<ArrowRight size={18} /></button></div>
    <div className="camp-resources"><span><Coins size={16} />{state.gold} 通货</span><span><Package size={16} />{state.supply} 补给</span></div>
  </main>;
}
