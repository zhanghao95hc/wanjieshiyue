import { CompanyPanel } from './CompanyPanel';
import { activeParty, chapterRoster } from '../game/expedition';
import { useState } from 'react';
import { ArrowRight, BookOpen, Check, Flag, Heart, Shield, ScrollText } from 'lucide-react';
import { CAMP_EVENTS } from '../game/data';
import { displayName, FINAL_BONDS, ROUTES } from '../game/finale';
import { trainingBenefit } from '../game/preparation';
import type { Campaign, CampaignAction, FinalMission, HeroId } from '../game/types';
import { Portrait } from './Portrait';
import { CareerSelect } from './CareerSelect';
import { GrowthPreview } from './GrowthPreview';

export function Council({ state, dispatch }: { state: Campaign; dispatch: (a: CampaignAction) => void }) {
  const [tab, setTab] = useState<'vote' | 'class' | 'bond' | 'company'>('vote');
  const [hero, selectHero] = useState<HeroId>(state.taught[0] ?? 'lan');
  const [route, choose] = useState<FinalMission>('testimony');
  const record = state.bridgeRecord!, trained = state.taught.includes(hero);
  return <main className="council-screen campus-folio">
    <header className="council-scene">
      <div className="folio-figure" aria-hidden="true">
        <Portrait key={route} id={route === 'testimony' ? 'brun' : 'natasha'} variant="dialogue"/>
      </div>
      <div className="council-caption"><p className="folio-date">霜叶月 · 第二周</p><h1>庭前议事</h1><span>东岸的马车刚卸完药箱，学宫就收到了封仓令。<br/>钟响之前，导师要替这份账册找一个去处。</span></div>
    </header>
    <section className="council-desk paper-panel">
      <nav className="camp-tabs" aria-label="第二周日程">{([['vote','议事',Flag],['company','编队',Shield],['class','研修',BookOpen],['bond','支援',Heart]] as const).map(([id,label,Icon]) => <button key={id} aria-pressed={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><Icon size={17}/>{label}</button>)}</nav>
      {tab === 'company' && <CompanyPanel state={state} dispatch={dispatch}/>}
      {tab === 'vote' && <div className="council-page"><p className="desk-meta">诸界学宫 · 议事厅</p><h2>账册交给谁？</h2><p>两份请愿都需要混编队护送。你只能带队赶赴一处。</p>
        <div className="council-routes">{(Object.keys(ROUTES) as FinalMission[]).map(id => <button key={id} aria-pressed={route === id} onClick={() => choose(id)}>
          <strong>{ROUTES[id].name}</strong><span>{ROUTES[id].speaker}</span><p>{ROUTES[id].pitch}</p><small><Flag size={14}/>{ROUTES[id].objective}</small>
        </button>)}</div><p className="council-record"><ScrollText size={16}/>{route === 'testimony' ? record.rescued === 2 ? '两辆车都已返程。车夫给证人车加装了8点护盾。' : '仅一辆车返程。证人车缺少额外护板。' : record.device ? '已取得权限印记。信使的10点护盾已解除。' : '尚无权限印记。信使保有10点护盾。'}</p>
        <button className="button primary full" disabled={activeParty(state).length !== 6} onClick={() => dispatch({ type: 'CHOOSE_ROUTE', route })}>签署行动令 · {ROUTES[route].name}<ArrowRight size={17}/></button><p className="small-print">六位新伙伴已报到，可在编队页调整阵容。签署后结束本周研修与支援。可在顶部手动存档。</p>
      </div>}
      {tab === 'class' && <div className="council-page"><p className="desk-meta">课后指导 · 尚余 {state.lessons} 席</p><h2>返程后的第一课</h2><p>已受指导的伙伴可自由更换职业。花60通货可为一位新伙伴补训；现有{state.gold}通货。</p>
        <div className="teaching-portraits">{chapterRoster(state).map(id => <button key={id} aria-label={displayName(state,id)} aria-pressed={hero===id} className={hero===id?'active':''} onClick={()=>selectHero(id)}><Portrait id={id} face/></button>)}</div>
        <h3>{displayName(state,hero)} <small>Lv.{state.roster[hero].level}</small></h3>
        <GrowthPreview state={state} hero={hero}/>
        {trained ? <CareerSelect state={state} hero={hero} dispatch={dispatch}/> : <><fieldset className="career-select"><legend>补训方向</legend>{(['attack','guard'] as const).map(focus=><button key={focus} aria-pressed={state.roster[hero].focus===focus} onClick={()=>dispatch({type:'FOCUS',hero,focus})}><strong>{focus==='attack'?'进攻研修':'守护研修'}</strong><small>{trainingBenefit(hero,focus)}</small></button>)}</fieldset><button className="button full" disabled={!state.lessons || state.gold < 60} onClick={()=>dispatch({type:'MENTOR',hero})}><BookOpen size={16}/>安排补训 · 60通货</button></>}
      </div>}
      {tab === 'bond' && <div className="council-page"><p className="desk-meta">支援手记 · 一次深谈</p><h2>并肩走过断桥</h2><p>从第一周结下羁绊的伙伴中选一组。深谈后支援升至B，两人在2格内额外获得命中+5、双防+1。</p>
        {Object.entries(FINAL_BONDS).map(([id,story])=>{const pair=CAMP_EVENTS.find(e=>e.id===id)!.pair, done=state.advancedBond===id;
          return <article className="bond-chapter" key={id}><div><Portrait face id={pair[0]}/><Portrait face id={pair[1]}/><h3>{story.title}</h3></div>{done && <p>{story.text}</p>}<button className="button full" disabled={!state.bonds.includes(id)||!!state.advancedBond} onClick={()=>dispatch({type:'DEEPEN',bond:id})}>{done?<Check size={15}/>:<Shield size={15}/>} {done?'已解锁支援B':!state.bonds.includes(id)?'第一周未建立羁绊':state.advancedBond?'本周深谈已结束':'一起复盘'}</button></article>})}
      </div>}
    </section></main>;
}
