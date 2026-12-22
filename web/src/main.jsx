import { neutralTheme } from './theme.js';
import './app.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { App } from './App.jsx';

const KEY = 'flisk_platform_scheme';
const saved = () => { try { return localStorage.getItem(KEY) || 'system'; } catch { return 'system'; } };

function Root() {
  const [scheme, setScheme] = useState(saved);
  useEffect(() => {
    document.documentElement.dataset.scheme = scheme;
    try { localStorage.setItem(KEY, scheme); } catch { /* storage is blocked: the choice lasts for this visit */ }
  }, [scheme]);
  return <Theme theme={neutralTheme} mode={scheme}><App scheme={scheme} setScheme={setScheme} /></Theme>;
}
createRoot(document.getElementById('root')).render(<Root />);
