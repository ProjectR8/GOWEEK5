import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './style.css';
import './aurora/index.css';
import './touchGuard.css';
import './final.css';
import './liquid.css';
import './orbit.css';
import { WinterMode } from './Winter';
import '@fontsource-variable/golos-text';
import './winter.css';
import './appearance.css';
import './flat.css';
import { installTouchGuard } from './touchGuard';

installTouchGuard();
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><WinterMode><App /></WinterMode></React.StrictMode>);
