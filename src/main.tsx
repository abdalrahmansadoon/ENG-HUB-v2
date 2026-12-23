import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { BackendContext } from './data/context';
import type { Backend } from './data/store';
import { firebaseConfig } from './lib/config';
import { translate } from './lib/i18n';
import { quietContextMenu } from './lib/contextMenu';
import { registerServiceWorker } from './lib/pwa';
import { pushConfigured, withPush } from './lib/push';
import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/pages.css';
import './styles/home.css';
import './styles/study.css';
import './styles/lectures.css';
import './styles/quizzes.css';
import './styles/admin.css';
import './styles/ai.css';
import './styles/chat.css';
import './styles/calm.css';
import './styles/identity.css';
import './styles/rb-a.css';
import './styles/rb-b.css';
import './styles/rb-c.css';
import './styles/rb-d.css';
import './styles/rb-e.css';
import './styles/rb-f.css';
import './styles/rb-g.css';
import './styles/motion.css';
import './styles/redesign.css';
import { FeedbackProvider } from './ui/feedback';
import { PrefsProvider } from './ui/prefs';

const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'ar');

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="fallback"><p>{translate(lang(), 'errGeneric')}</p><button className="btn" onClick={() => location.reload()}>{translate(lang(), 'retry')}</button></div>;
  }
}

// بعد نشر نسخة جديدة قد تختفي ملفات النسخة المفتوحة: نعيد التحميل مرة واحدة.
addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem('enghub.reload') ?? 0);
    if (Date.now() - last < 20_000) return;
    sessionStorage.setItem('enghub.reload', String(Date.now()));
  } catch { return; }
  event.preventDefault();
  location.reload();
});
if (import.meta.env.PROD) registerServiceWorker();
quietContextMenu();

const root = createRoot(document.getElementById('root')!);

async function start() {
  // يُحمّل Firebase فقط عند الحاجة إليه.
  const base: Backend = firebaseConfig
    ? (await import('./data/firebase')).createFirebaseBackend(firebaseConfig)
    : (await import('./data/demo')).createDemoBackend();
  const backend = pushConfigured ? withPush(base) : base;
  root.render(
    <StrictMode>
      <Boundary>
        <BackendContext.Provider value={backend}>
          <PrefsProvider><FeedbackProvider><App /></FeedbackProvider></PrefsProvider>
        </BackendContext.Provider>
      </Boundary>
    </StrictMode>,
  );
}
start().catch((e) => { console.error(e); root.render(<p className="empty">{translate(lang(), 'errGeneric')}</p>); });
