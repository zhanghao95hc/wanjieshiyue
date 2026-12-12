import { useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsRight } from 'lucide-react';
import type { DialogueLine } from '../game/types';
import { Portrait } from './Portrait';
import { sound } from '../lib/audio';

interface StoryProps {
  lines: DialogueLine[];
  title: string;
  background?: string;
  onFinish: () => void;
  choices?: [string, string];
  onChoice?: (i: number) => void;
  position?: number;
  onProgress?: (i: number) => void;
  read?: boolean;
}

export function Story({ lines, title, background, onFinish, choices, onChoice, position, onProgress, read = false }: StoryProps) {
  const [localIndex, setIndex] = useState(0);
  // Looking back is local. A save always resumes at the furthest spoken line.
  const [back, setBack] = useState(0);
  const latest = Math.max(0, Math.min(position ?? localIndex, lines.length - 1));
  const index = Math.max(0, latest - back);
  const line = lines[index];
  const last = index === lines.length - 1;
  const next = () => {
    sound('select');
    if (back) { setBack(back - 1); return; }
    if (last) { onFinish(); return; }
    setIndex(index + 1);
    onProgress?.(index + 1);
  };
  return (
    <div className="story-screen folio-scene" style={background ? { backgroundImage: `url(${background})` } : undefined}>
      <div className="story-title"><img src="/assets/folio/crest.svg" alt="" /><span>{title}</span></div>
      <div className="story-character">
        <Portrait key={line.speaker} id={line.speaker} variant="dialogue" />
      </div>
      <div className="dialogue-box" role="region" aria-label="剧情对话" aria-live="polite">
        <div className="dialogue-speaker">
          <img src="/assets/folio/crest.svg" alt="" />
          <h2>{line.name}</h2>
        </div>
        <span className="line-count">{index + 1} / {lines.length}</span>
        <p key={index}>{line.text}</p>
        <div className="dialogue-tools">
          {index > 0 && <button className="story-previous" onClick={() => setBack(back + 1)}>
            <ChevronLeft size={16} />上一句
          </button>}
          {last && choices && onChoice ?
            <div className="dialogue-choices">{choices.map((choice, i) => (
              <button key={choice} className="button" onClick={() => { sound('select'); onChoice(i); }}>
                <ChevronRight size={16} />{choice}
              </button>
            ))}</div>
            : <button className="dialogue-next" onClick={next}>{last ? '继续旅程' : '继续'}<ChevronRight size={18} /></button>}
        </div>
      </div>
      {!choices && <button className="story-skip" onClick={onFinish}>{read ? '跳过已读剧情' : '跳过本段剧情'}<ChevronsRight size={17} /></button>}
    </div>
  );
}
