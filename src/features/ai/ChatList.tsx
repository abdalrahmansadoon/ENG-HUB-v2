import { Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { matches, sections, type AiChat } from '../../lib/aiChats';
import { modelOf } from '../../lib/aiModels';
import { formatShort } from '../../lib/dates';
import { useFeedback } from '../../ui/feedback';
import { Empty } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';

const titles = { today: 'aiToday', week: 'aiWeek', older: 'aiOlder' } as const;

/** سجل المحادثات: بحث في العناوين والنصوص، مجمّع بالأيام. onRemove غيابه = للقراءة فقط (عرض الإدارة). */
export default function ChatList({ chats, current, onOpen, onRemove }: { chats: AiChat[]; current?: string; onOpen(chat: AiChat): void; onRemove?(chat: AiChat): void | Promise<void> }) {
  const { t, lang } = usePrefs();
  const { confirm, run } = useFeedback();
  const [query, setQuery] = useState('');
  const groups = useMemo(() => sections(chats.filter((c) => matches(c, query))), [chats, query]);
  return (
    <div className="ai-list">
      <label className="search"><Search size={18} aria-hidden /><input type="search" value={query} placeholder={t('aiSearchChats')} aria-label={t('aiSearchChats')} onChange={(e) => setQuery(e.target.value)} /></label>
      <div className="ai-list-scroll">
      {!groups.length && <Empty title={t('aiHistoryEmpty')} />}
      {groups.map((g) => (
        <section key={g.section} className="ai-list-group">
          <h3>{t(titles[g.section])}</h3>
          <ul>
            {g.chats.map((c) => (
              <li key={c.id} className={c.id === current ? 'is-current' : undefined}>
                <button type="button" className="ai-list-open" aria-current={c.id === current ? 'true' : undefined} onClick={() => onOpen(c)}>
                  <strong dir="auto">{c.title || t('aiNewChat')}</strong>
                  <small className="muted"><bdi>{formatShort(c.updatedAt, lang)}</bdi> · {modelOf(c.model).name[lang === 'en' ? 1 : 0]}{c.about ? ` · ${c.about}` : ''}</small>
                </button>
                {onRemove && <button type="button" className="icon-btn danger" aria-label={`${t('aiDeleteChat')}: ${c.title}`} onClick={async () => { if (await confirm('aiDeleteAsk')) await run(() => Promise.resolve(onRemove(c)), 'deleted'); }}><Trash2 size={18} aria-hidden /></button>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      </div>
    </div>
  );
}
