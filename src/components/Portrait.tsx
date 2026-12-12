import { isRecruit } from '../game/company';
import { isPrincipal, actorBust, type Artwork } from '../game/actor-art';
import type { CSSProperties } from 'react';

export function Portrait({ id, className = '', face = false, style, variant = 'token' }: { id: Artwork; className?: string; face?: boolean; style?: CSSProperties; variant?: 'token' | 'dialogue' }) {
  if (isPrincipal(id)) return <span className={`portrait enemy-bust ${face?'portrait-face':''} ${className}`} aria-hidden="true" style={style}>
    <span className="sprite-art" data-character={id} style={{backgroundImage:`url(${actorBust(id)})`,backgroundSize:'cover',backgroundPosition:'center top',backgroundRepeat:'no-repeat'}}/>
  </span>;
  const enemy = ['bandit', 'archer', 'mage', 'wagon'].includes(id);
  const closeup = face || variant === 'dialogue';
  const sheet = face && isRecruit(id) ? 'faces' : enemy ? id !== 'wagon' && closeup ? 'portraits' : 'enemies' : closeup ? 'portraits' : 'heroes';
  const expanded = !face && variant === 'dialogue' && (id === 'liang' || id === 'lan' || id === 'zhao');
  const src = expanded ? `/assets/folio/${id}.webp` : `/assets/characters/${sheet}/${id}.webp`;
  const backgroundSize = expanded ? 'auto 97%' : face && isRecruit(id) ? 'cover' : 'contain';
  return <span className={`portrait ${isRecruit(id) ? 'company-portrait' : ''} ${face ? 'portrait-face' : ''} ${className}`} aria-hidden="true" style={style}>
    <span className="sprite-art" data-character={id} data-expanded={expanded || undefined} style={{ backgroundImage: `url(${src})`, backgroundSize, backgroundPosition: face && isRecruit(id) ? 'center top' : 'center bottom', backgroundRepeat: 'no-repeat' }} />
  </span>;
}
