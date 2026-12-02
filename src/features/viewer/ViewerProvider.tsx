import { createContext, lazy, Suspense, useCallback, useContext, useState, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { safeUrl } from '../../lib/video';
import { viewKind } from '../../lib/viewer';
import type { ViewFile } from './Viewer';

const Viewer = lazy(() => import('./Viewer'));
const Context = createContext<(file: ViewFile) => void>(() => {});
export const useViewer = () => useContext(Context);

/** عارض واحد للتطبيق كله: أي مكان يستدعي useViewer() أو يستعمل ViewLink. يُحمَّل عند أول فتح فقط. */
export function ViewerProvider({ children }: { children: ReactNode }) {
  const [file, setFile] = useState<ViewFile | null>(null);
  const open = useCallback((f: ViewFile) => { const url = safeUrl(f.url); if (url) setFile({ ...f, url }); }, []);
  return (
    <Context.Provider value={open}>
      {children}
      {file && <Suspense fallback={null}><Viewer file={file} onClose={() => setFile(null)} /></Suspense>}
    </Context.Provider>
  );
}

/** رابط عادي يفتح العارض بالنقر العادي، ويبقى رابطاً حقيقياً للنقر الأوسط والنسخ وقارئ الشاشة. */
export function ViewLink({ url, name, children, ...rest }: { url: string; name?: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'>) {
  const open = useViewer();
  const href = safeUrl(url);
  return (
    <a {...rest} href={href || undefined} target="_blank" rel="noopener noreferrer"
      onClick={(e) => { if (!href || viewKind(href) === 'other' || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); open({ url: href, name }); }}>{children}</a>
  );
}
