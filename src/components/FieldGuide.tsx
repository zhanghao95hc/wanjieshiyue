import { useMemo, useState } from 'react';
import { Check, Focus, Shield, Sparkle, Swords } from 'lucide-react';
import { actorArt, equipmentLabel } from '../game/actor-art';
import { key, supportFor } from '../game/battle';
import { cellStyle } from '../game/battlefield';
import { fieldGuide, illustrations, pieceFor, type FieldEntry, type Illustration } from '../game/field-guide';
import { deploymentNodes, rescueDeadline } from '../game/expedition';
import type { Battle, Expedition, MissionId, Point, Unit } from '../game/types';
import { Portrait } from './Portrait';

const coordinate = (p: Point) => String.fromCharCode(65 + p.x) + (p.y + 1);

export function useFieldGuide(battle: Battle) {
  const [pin, setPin] = useState<string>();
  const entries = useMemo(() => fieldGuide(battle), [battle]);
  const pinned = entries.find(n => n.id === pin && !n.retired);
  const captions = useMemo(() => new Map(entries.filter(n => n.caption).map(n => [key(n), n.caption])), [entries]);
  return { entries, captions, pinned, mark: (id: string) => setPin(prev => prev === id ? undefined : id) };
}
type Guide = ReturnType<typeof useFieldGuide>;

export function PaintedPiece({ piece }: { piece: Illustration }) {
  const index = illustrations.indexOf(piece);
  return <i className="painted-piece" aria-hidden="true" data-piece={piece}
    style={{ backgroundPosition: `${index % 3 * 50}% ${Math.floor(index / 3) * 50}%` }} />;
}

export function FieldBrief({ expedition, staged }: { expedition: Expedition; staged: boolean }) {
  const beacon = expedition.mission === 'beacon';
  const hints: Record<string, string> = {
    north: beacon ? '先亮 · 全队护盾补至 6' : '击退守卫后复位',
    south: beacon ? '先亮 · 全队回复 8' : '击退守卫后复位',
    rescue: `第 ${rescueDeadline} 轮结束前救艇`,
    signal: staged ? '守住两端后发信号' : '双灯亮后发信号',
    gauge: '最后开闸者返回交表',
    heater: '相邻护送 · 每轮一次',
    valve: staged ? '送至阀旁并开阀' : '相邻开阀',
  };
  return <div className="deployment-guide" aria-label="战场要点">
    {deploymentNodes(expedition, staged).map(n => <div key={n.id}>
      <PaintedPiece piece={pieceFor(expedition.mission, n.id)}/>
      <div><b>{n.name} <em>{coordinate(n)}</em></b>
        <small>{hints[expedition.mission === 'kiln' && n.id !== 'heater' ? 'valve' : n.id]}</small>
      </div>
    </div>)}
  </div>;
}

const emblems: Partial<Record<MissionId, Illustration>> = {
  bridge: 'device', foundry: 'gauge', kiln: 'heater', beacon: 'signal',
};
export function MissionSeal({ mission }: { mission: MissionId }) {
  const emblem = emblems[mission];
  return emblem ? <PaintedPiece piece={emblem} /> : <Swords size={32} />;
}

export function MapPieces({ guide, mission, spatial }: { guide: Guide; mission: MissionId; spatial?: boolean }) {
  const position = (n: FieldEntry) => spatial ? { 'data-world-marker': key(n) } : { style: cellStyle(mission, n) };
  const { pinned } = guide;
  return <>
    <div className={spatial ? 'world-marker-layer field-pieces' : 'objective-markers field-pieces'} aria-hidden="true">
      {guide.entries.map(n => n.caption && n.piece && n.id !== 'heater' &&
        <span key={n.id} {...position(n)} className="field-piece" data-id={n.id}
          data-done={n.done} data-busy={n.occupied} data-expired={n.retired} data-urgent={n.urgent}>
          <PaintedPiece piece={n.piece} />
          <span>{n.done ? '✓ ' : ''}{n.id === 'rescue' ? '绞盘' : n.name}</span>
        </span>)}
    </div>
    {pinned && <div className={spatial ? 'world-marker-layer marked-location' : 'objective-markers marked-location'} aria-hidden="true">
      <span key={pinned.id} {...position(pinned)} className="field-pin"><b>{coordinate(pinned)}</b></span>
    </div>}
  </>;
}

function FieldPortrait({ unit: u, battle }: { unit: Unit; battle: Battle }) {
  const guard = supportFor(battle, u).defense;
  const range = u.range[0] === u.range[1] ? u.range[0] : u.range.join('–');
  return <aside className="field-portrait" data-side={u.side} aria-label="当前单位">
    <div className="field-likeness">
      {u.id === 'heater' ? <PaintedPiece piece="heater" /> : <Portrait key={u.id} id={actorArt(u)} variant="dialogue" />}
    </div>
    <div className="field-ribbon"><strong>{u.name}</strong><span>{u.role}</span></div>
    <div className="field-measures">
      <div><b>HP</b><span>{u.hp} <small>/ {u.maxHp}</small></span>{u.shield > 0 && <em><Shield size={13}/>{u.shield}</em>}</div>
      <div className="field-vitality"><i style={{ width: u.hp / u.maxHp * 100 + '%' }} /></div>
      <dl>
        <div><dt>{u.magic ? '魔力' : '攻击'}</dt><dd>{u.power}</dd></div>
        <div><dt>防御</dt><dd>{u.def + guard}</dd></div>
        <div><dt>魔防</dt><dd>{u.res + guard}</dd></div>
        <div><dt>移动</dt><dd>{u.move}</dd></div>
      </dl>
      {u.side !== 'neutral' && <p>{u.magic ? <Sparkle size={15}/> : <Swords size={15}/>}{equipmentLabel(u)}<span>射程 {range}</span></p>}
    </div>
  </aside>;
}

export function FieldGuide({ battle, unit, guide }: { battle: Battle; unit?: Unit; guide: Guide }) {
  return <div className="field-guide">
    {unit && <FieldPortrait unit={unit} battle={battle} />}
    <aside className="field-objectives" aria-label="战术标记">
      <h3><img src="/assets/folio/crest.svg" alt="" />{battle.mission === 'training' ? '演习对手' : '战场要点'}</h3>
      {guide.entries.map(n => <button key={n.id} type="button" aria-pressed={guide.pinned?.id === n.id}
        disabled={n.retired} data-done={n.done} data-urgent={n.urgent}
        onClick={() => guide.mark(n.id)} title={n.caption || n.name}>
        {n.piece ? <PaintedPiece piece={n.piece} /> : n.actor && <Portrait id={actorArt(n.actor)} face={n.actor.portrait !== 'wagon'} />}
        <span><strong>{n.name}</strong><small>{n.detail}</small></span>
        <em>{n.done && <Check size={13}/>}{!n.retired && coordinate(n)}</em>
      </button>)}
      <p><Focus size={13}/>{guide.pinned ? '再次点击取消标记' : '点击标记位置'}</p>
    </aside>
  </div>;
}
