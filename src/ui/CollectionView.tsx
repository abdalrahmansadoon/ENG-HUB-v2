import { LayoutGrid, List } from 'lucide-react';
import { useState } from 'react';
import { usePrefs } from './prefs';

export type CollectionLayout = 'rows' | 'grid';

/** Keep each collection's display preference independently. */
export function useCollectionView(key: string, initial: CollectionLayout = 'rows') {
  const storageKey = `enghub.view.${key}`;
  const [view, setView] = useState<CollectionLayout>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved === 'rows' || saved === 'grid' ? saved : initial;
    } catch { return initial; }
  });
  const change = (next: CollectionLayout) => {
    setView(next);
    try { localStorage.setItem(storageKey, next); } catch { /* storage unavailable */ }
  };
  return { view, change };
}

export function ViewPicker({ view, change }: ReturnType<typeof useCollectionView>) {
  const { lang } = usePrefs();
  const ar = lang === 'ar';
  return (
    <div className="view-picker" role="group" aria-label={ar ? 'طريقة العرض' : 'Display layout'}>
      <button type="button" aria-pressed={view === 'rows'} onClick={() => change('rows')}>
        <List size={18} aria-hidden />{ar ? 'صفوف' : 'Rows'}
      </button>
      <button type="button" aria-pressed={view === 'grid'} onClick={() => change('grid')}>
        <LayoutGrid size={18} aria-hidden />{ar ? 'مصفوفة' : 'Grid'}
      </button>
    </div>
  );
}
