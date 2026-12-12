import { useState } from 'react';
import { ArrowRight, ChevronRight, MessageCircle } from 'lucide-react';
import type { DialogueLine } from '../game/types';
import { Portrait } from './Portrait';
import { sound } from '../lib/audio';

export function Story({ lines, title, background, onFinish, choices, onChoice, position, onProgress, read = false }: { lines: DialogueLine[]; title: string; background?: string; onFinish: () => void; choices?: [string, string]; onChoice?: (i: number) => void; position?: number; onProgress?: (i: number) => void; read?: boolean }) {
  const [localIndex, setIndex] = useState(0), index = Math.max(0, Math.min(position ?? localIndex, lines.length - 1)), line = lines[index], last = index === lines.length - 1;
  const next = () => { sound('select'); if (last) onFinish(); else { setIndex(index + 1); onProgress?.(index + 1); } };
  return <div className="story-screen" style={background ? {backgroundImage: `url(${background})`} : undefined}>
    <div className="story-title"><span className="ornament">◇</span><span>{title}</span><span className="ornament">◇</span></div>
    <div className="story-character"><Portrait key={line.speaker} id={line.speaker} variant="dialogue" /></div>
    <div className="dialogue-box" role="region" aria-label="剧情对话">
      <div className="dialogue-speaker"><MessageCircle size={17} /><h2>{line.name}</h2><span>{index + 1} / {lines.length}</span></div>
      <p key={`${index}-${line.speaker}`}>{line.text}</p>
      {last && choices && onChoice ? <div className="dialogue-choices">{choices.map((choice, i) => <button key={choice} className="button" onClick={() => { sound('select'); onChoice(i); }}><ChevronRight size={16} />{choice}</button>)}</div> : <button className="dialogue-next" onClick={next}>{last ? '继续旅程' : '继续'}<ArrowRight size={18} /></button>}
    </div>
    {!choices ? <button className="story-skip" onClick={onFinish}>{read ? '跳过已读剧情' : '跳过本段剧情'} <ChevronRight size={15} /></button> : null}
  </div>;
}
