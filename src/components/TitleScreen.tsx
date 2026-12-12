import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Feather, Settings } from 'lucide-react';
import type { Campaign } from '../game/types';
import { sound } from '../lib/audio';
import { ResumeSummary } from './CampaignStatus';

type TitleProps = {
  saved: Campaign | null;
  suspended: boolean;
  resume: () => void;
  open: (item: 'new' | 'save' | 'help' | 'settings') => void;
};

export function TitleScreen({ saved, suspended, resume, open }: TitleProps) {
  const menu = useRef<HTMLElement>(null);
  const [cursor, setCursor] = useState(0);
  const items = [
    ...(saved ? [{ label: '继续旅程', action: resume }] : []),
    { label: '开始新旅程', action: () => open('new') },
    { label: '存档与备份', action: () => open('save'), accessible: '读取存档与备份' },
    { label: '操作手册', action: () => open('help') },
  ];

  useEffect(() => {
    if (suspended) return;
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      const options = menu.current?.querySelectorAll('button');
      if (!options?.length) return;
      if (event.key === 'Enter' && (document.activeElement === document.body || menu.current?.contains(document.activeElement))) {
        event.preventDefault();
        if (!event.repeat) options[cursor]?.click();
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const delta = event.key === 'ArrowUp' ? -1 : 1;
        options[(cursor + delta + options.length) % options.length].focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [suspended, cursor]);

  return (
    <main className="title-screen frontispiece" inert={suspended}>
      <div className="cover-art" aria-hidden="true" />
      <div className="cover-breeze" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
      <div className="cover-frame" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="cover-column" data-resume={!!saved}>
        <h1><img src="/assets/folio/logotype.webp" width="1672" height="941" alt="万界誓约" /></h1>
        <h2>断桥来信</h2>
        <nav aria-label="标题菜单" ref={menu} className="cover-commands">
          {items.map((item, i) => (
            <button key={item.label} aria-label={item.accessible} className={cursor === i ? 'selected' : ''}
              onPointerEnter={e => {
                if (e.pointerType === 'touch') return;
                setCursor(i);
                if (menu.current?.contains(document.activeElement)) e.currentTarget.focus({ preventScroll: true });
              }}
              onFocus={() => setCursor(i)}
              onClick={() => { sound('select'); item.action(); }}>
              <span>{item.label}</span>
              <i aria-hidden="true" />
            </button>
          ))}
        </nav>
        {saved && <ResumeSummary state={saved} />}
      </div>
      <button className="cover-settings" onClick={() => open('settings')}><Settings aria-hidden="true" />设置</button>
    </main>
  );
}

type EnrolProps = {
  saved: boolean;
  name: string;
  setName: (value: string) => void;
  difficulty: Campaign['difficulty'];
  setDifficulty: (value: Campaign['difficulty']) => void;
  start: () => void;
  cancel: () => void;
};

export function Enrolment({ saved, name, setName, difficulty, setDifficulty, start, cancel }: EnrolProps) {
  return (
    <form className="enrolment" onSubmit={e => { e.preventDefault(); start(); }}>
      <p className="enrol-vow">来自不同世界的我们，<br />在同一片土地上，许下归来的誓言。</p>
      <label className="sign-line">你的名字
        <span><Feather size={18} aria-hidden="true" />
          <input aria-label="你的名字" value={name} maxLength={8} placeholder="澜"
            onFocus={e => e.target.select()} onChange={e => setName(e.target.value)} />
        </span>
      </label>
      <fieldset>
        <legend>战斗难度</legend>
        <div>{(['story', 'standard'] as const).map(mode => (
          <button type="button" key={mode} aria-pressed={difficulty === mode}
            onClick={() => { setDifficulty(mode); sound('select'); }}>
            {mode === 'story' ? '故事' : '标准'}
          </button>
        ))}</div>
        <p aria-live="polite">{difficulty === 'story' ? '敌方较弱，撤离时间更充裕。' : '注重站位、反击与协作。'}伙伴战败后本场撤退。</p>
      </fieldset>
      {saved && <p className="replace-warning">新旅程会替换当前自动存档。手动存档仍会保留。</p>}
      <footer>
        <button type="button" className="button" onClick={cancel}>返回</button>
        <button type="submit" className="button primary">{saved ? '确认新旅程' : '启程'}<ArrowRight size={17} /></button>
      </footer>
    </form>
  );
}
