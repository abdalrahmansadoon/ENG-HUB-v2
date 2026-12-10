import { Search } from '../../ui/brandIcons';
import { useState } from 'react';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import type { AiSettings } from '../../data/types';
import { cleanChats, MAX_CHATS, type AiChat } from '../../lib/aiChats';
import { aiModels, modelOf } from '../../lib/aiModels';
import { formatShort } from '../../lib/dates';
import { normalize } from '../../lib/search';
import { useFeedback } from '../../ui/feedback';
import { Avatar, Dialog, Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import ChatList from '../ai/ChatList';
import Markdown from '../ai/Markdown';
import type { Directory } from './useDirectory';

/** الخادم يستعمل هذه القيم إن لم تضبط الإدارة غيرها (انظر push-worker/src/ai.ts). */
const DEFAULT_PER_USER = 40, DEFAULT_TOTAL = 280;

/** تحكم الإدارة بالمساعد، وقراءة محادثات الأعضاء. الضبط للمشرف الكامل، والقراءة لمن يدير الأعضاء. */
export default function AiAdmin({ directory }: { directory: Directory }) {
  const { rules16, isAdmin } = useSession();
  const { t } = usePrefs();
  const settings = useDoc<AiSettings>(rules16 ? 'settings/ai' : null);
  if (!rules16) return <p className="notice">{t('aiAdminNeedRules')}</p>;
  if (settings.loading || settings.error) return <Status loading={settings.loading} error={settings.error} />;
  return (
    <>
      <Controls key={settings.data?.at ?? 0} initial={settings.data} editable={isAdmin} />
      <MemberChats directory={directory} />
    </>
  );
}

function Controls({ initial, editable }: { initial: AiSettings | null; editable: boolean }) {
  const { t, lang } = usePrefs();
  const { user } = useSession();
  const store = useStore();
  const { run } = useFeedback();
  const i = lang === 'en' ? 1 : 0;
  const [enabled, setEnabled] = useState(initial?.enabled !== false);
  const [models, setModels] = useState<string[]>(initial?.models ?? aiModels.map((m) => m.key));
  const [perUser, setPerUser] = useState(String(initial?.perUser ?? DEFAULT_PER_USER));
  const [total, setTotal] = useState(String(initial?.total ?? DEFAULT_TOTAL));
  const [notice, setNotice] = useState(initial?.notice ?? '');
  const save = () => run(() => store.set('settings/ai', {
    enabled, models, perUser: Math.max(0, Math.round(Number(perUser) || 0)), total: Math.max(0, Math.round(Number(total) || 0)),
    notice: notice.trim().slice(0, 200), at: NOW, by: user.uid,
  }), 'aiAdminSaved');
  const toggle = (key: string, on: boolean) => setModels((all) => (on ? [...all, key] : all.filter((x) => x !== key)));
  return (
    <section className="group">
      <h2>{t('aiAdminTitle')}</h2>
      {!enabled && <p className="notice">{t('aiAdminOff')}</p>}
      {!editable && <p className="muted">{t('aiAdminOnlyAdmin')}</p>}
      <form className="form ai-admin" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <fieldset disabled={!editable}>
          <label className="check"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /><span>{t('aiAdminEnabled')}</span></label>
          <div className="field">
            <span className="label">{t('aiAdminModels')}</span>
            {aiModels.map((m) => (
              <label key={m.key} className="check">
                <input type="checkbox" checked={models.includes(m.key)} onChange={(e) => toggle(m.key, e.target.checked)} />
                <span>{m.name[i]} <small className="muted">· <bdi>{m.cost}</bdi> {t('aiPointsUnit')} · {m.hint[i]}</small></span>
              </label>
            ))}
          </div>
          <div className="two">
            <label className="field"><span className="label">{t('aiAdminPerUser')}</span><input type="number" inputMode="numeric" min={0} max={1000} value={perUser} onChange={(e) => setPerUser(e.target.value)} /></label>
            <label className="field"><span className="label">{t('aiAdminTotal')}</span><input type="number" inputMode="numeric" min={0} max={10000} value={total} onChange={(e) => setTotal(e.target.value)} /></label>
          </div>
          <p className="muted">{t('aiAdminHelp')}</p>
          <label className="field"><span className="label">{t('aiAdminNotice')}</span><textarea rows={2} maxLength={200} value={notice} onChange={(e) => setNotice(e.target.value)} /></label>
        </fieldset>
        {editable && <div className="actions"><button type="submit" className="btn primary">{t('save')}</button></div>}
      </form>
    </section>
  );
}

function MemberChats({ directory }: { directory: Directory }) {
  const { t, lang } = usePrefs();
  const [search, setSearch] = useState('');
  const [member, setMember] = useState('');
  const [viewing, setViewing] = useState<AiChat | null>(null);
  const needle = normalize(search);
  const found = directory.entries.filter((x) => !needle || normalize(`${x.name} ${x.email}`).includes(needle));
  const chosen = directory.entries.find((x) => x.id === member);
  return (
    <section className="group">
      <h2>{t('aiAdminChats')}</h2>
      <p className="muted">{t('aiAdminReadOnly')}</p>
      <label className="search"><Search size={18} aria-hidden /><input type="search" value={search} placeholder={t('aiAdminSearch')} aria-label={t('aiAdminSearch')} onChange={(e) => setSearch(e.target.value)} /></label>
      <ul className="ai-members">
        {found.map((x) => (
          <li key={x.id}>
            <button type="button" className="row" aria-pressed={x.id === member} onClick={() => setMember(x.id)}>
              <Avatar name={x.name} url={x.photoURL} tone={memberTone(x.id)} />
              <span className="row-main"><strong>{x.name}</strong>{x.email && <small className="muted" dir="ltr">{x.email}</small>}</span>
            </button>
          </li>
        ))}
      </ul>
      {chosen ? <Chats key={chosen.id} uid={chosen.id} name={chosen.name} onOpen={setViewing} /> : <p className="muted">{t('aiAdminPick')}</p>}
      {viewing && (
        <Dialog title={viewing.title || t('aiAssistant')} onClose={() => setViewing(null)} className="ai-dialog">
          <p className="muted"><bdi>{formatShort(viewing.updatedAt, lang)}</bdi>{viewing.about ? ` · ${viewing.about}` : ''} · <bdi>{viewing.messages.length}</bdi> {t('aiAdminMessages')}</p>
          <div className="ai-log ai-transcript">
            {viewing.messages.map((m, n) => m.role === 'user'
              ? <article key={n} className="ai-msg is-user"><p dir="auto">{m.content}</p></article>
              : <article key={n} className="ai-msg is-assistant"><Markdown text={m.content} /><footer className="ai-msg-foot"><small className="muted">{t('aiAnswerBy')}: {modelOf(m.model).name[lang === 'en' ? 1 : 0]}</small></footer></article>)}
          </div>
        </Dialog>
      )}
    </section>
  );
}

function Chats({ uid, name, onOpen }: { uid: string; name: string; onOpen(chat: AiChat): void }) {
  const { t } = usePrefs();
  const chats = useCollection<AiChat>(`users/${uid}/aiChats`, { orderBy: ['updatedAt', 'desc'], limit: MAX_CHATS });
  if (chats.loading || chats.error) return <Status loading={chats.loading} error={chats.error} />;
  const list = cleanChats(chats.data);
  return (
    <div className="ai-member-chats">
      <h3>{name}</h3>
      {list.length ? <ChatList chats={list} onOpen={onOpen} /> : <Empty title={t('aiAdminNoChats')} />}
    </div>
  );
}
