import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { GameRecovery } from './components/GameRecovery';
import '@fontsource-variable/noto-serif-sc';
import './styles.css';
import './battle-ui.css';
import './combat-animation.css';
import './tactical-polish.css';
import './spatial-battle.css';
import './council.css';
import './components/company.css';
import './campus-folio.css';
import './battle-heraldry.css';

import './dialogue.css';
import './folio.css';
import './cover.css';
createRoot(document.getElementById('root')!).render(<StrictMode><GameRecovery><App /></GameRecovery></StrictMode>);
