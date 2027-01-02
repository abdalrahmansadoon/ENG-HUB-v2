import { NIcon, Copy, Pencil, Search, Trash2 } from '../../ui/brandIcons';
import AiMark from './AiMark';
import { useMemo, useState } from 'react';
import { matches, sections, type AiChat } from '../../lib/aiChats';
import { modelOf } from '../../lib/aiModels';
import { formatShort } from '../../lib/dates';
import { useFeedback } from '../../ui/feedback';
import { Empty } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import RowMenu from './RowMenu';

const titles = { today: 'aiToday', week: 'aiWeek', older: 'aiOlder' } as const;

/**
 * سجل المحادثات: بحث، تجميع بالأيام، وقائمة ⋯ لكل محادثة (إعادة تسمية، نسخ كاملة، حذف).
 * غياب onRemove = للقراءة فقط (عرض الإدارة).
 */
export default function ChatList({ chats, current, onOpen, onRemove, onRename, icon = 'mark' }: {
  icon?: 'mark' | 'chat'; chats: AiChat[]; current?: string; onOpen(chat: AiChat): void; onRemove?(chat: AiChat): void | Promise<void>; onRename?(chat: AiChat, title: string): void | Promise<void>;
}) {
  const { t, lang } = usePrefs();
  const { confirm, run, toast } = useFeedback();
  const [query, setQuery] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const groups = useMemo(() => sections(chats.filter((c) => matches(c, query))), [chats, query]);
  const copyAll = async (c: AiChat) => {
    const text = c.messages.map((m) => `${m.role === 'user' ? (lang === 'en' ? 'Me' : 'أنا') : t('aiName')}:\n${m.content}`).join('\n\n');
    try { await navigator.clipboard.writeText(text); toast('aiCopied'); } catch { toast('errGeneric', true); }
  };
  const commit = async (c: AiChat) => {
    const title = renaming?.title.trim();
    setRenaming(null);
    if (title && title !== c.title && onRename) await run(() => Promise.resolve(onRename(c, title)), 'saved');
  };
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
                  {renaming?.id === c.id ? (
                    <input className="ai-rename" autoFocus onFocus={(e) => e.target.select()} value={renaming.title} maxLength={120} dir="auto" aria-label={t('aiRename')}
                      onChange={(e) => setRenaming({ id: c.id, title: e.target.value })} onBlur={() => void commit(c)}
                      onKeyDown={(e) => { if (e.key === 'Enter') void commit(c); if (e.key === 'Escape') setRenaming(null); }} />
                  ) : (
                    <button type="button" className="ai-list-open" title={`${formatShort(c.updatedAt, lang)} · ${modelOf(c.model).name[lang === 'en' ? 1 : 0]}`} aria-current={c.id === current ? 'true' : undefined} onClick={() => onOpen(c)}>
                      {icon === 'mark' ? <AiMark size="m" /> : <NIcon name="message" size={20} aria-hidden />}
                      <span className="ai-list-txt"><strong dir="auto">{c.title || t('aiNewChat')}</strong>
                      <small className="muted"><bdi>{formatShort(c.updatedAt, lang)}</bdi> · {modelOf(c.model).name[lang === 'en' ? 1 : 0]}{c.about ? ` · ${c.about}` : ''}</small></span>
                    </button>
                  )}
                  {onRemove && renaming?.id !== c.id && (
                    <RowMenu label={`${t('aiMore')}: ${c.title}`} items={[
                      ...(onRename ? [{ key: 'rename', label: t('aiRename'), Icon: Pencil, onSelect: () => setRenaming({ id: c.id, title: c.title }) }] : []),
                      { key: 'copy', label: t('aiExport'), Icon: Copy, onSelect: () => void copyAll(c) },
                      { key: 'delete', label: t('aiDeleteChat'), Icon: Trash2, danger: true, onSelect: async () => { if (await confirm('aiDeleteAsk')) await run(() => Promise.resolve(onRemove(c)), 'deleted'); } },
                    ]} />
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
