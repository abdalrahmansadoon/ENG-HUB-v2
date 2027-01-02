import { NIcon } from '../../ui/brandIcons';
import { useMemo, useState } from 'react';
import { useFeedback } from '../../ui/feedback';
import { Empty, Status } from '../../ui/kit';
import G3Head from './Head';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { printCards, saveCardImage } from './export';
import { useCards, useDecks } from './useCards';

/** تحديد بطاقات وتصديرها: PDF عبر الطباعة لما اختير، وصورة لكل بطاقة. */
export default function ExportView() {
  const { t, lang } = usePrefs();
  const { toast } = useFeedback();
  const decks = useDecks();
  const cards = useCards();
  const subjects = useSubjects();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const groups = useMemo(() => decks.data.map((d) => ({ d, own: cards.data.filter((c) => c.deckId === d.id) })).filter((g) => g.own.length), [decks.data, cards.data]);
  const all = groups.flatMap((g) => g.own);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const everything = all.length > 0 && picked.size === all.length;
  const exportPdf = () => {
    const chosen = groups.flatMap((g) => g.own.filter((c) => picked.has(c.id)).map((card) => ({ card, deck: g.d.name })));
    if (!chosen.length) { toast('g3PickFirst', true); return; }
    if (!printCards(chosen, dir, { q: t('eQuestion'), a: t('eAnswer'), title: t('flashcards') })) toast('errGeneric', true);
  };
  return (
    <div className="g3-page">
      <G3Head title={t('g3ExportTitle')} sub={t('g3ExportSub')} crumb={[t('g3Cards'), t('g3Export')]}>
        <button type="button" className="btn primary" disabled={!picked.size} onClick={exportPdf}><NIcon name="download" size={18} aria-hidden />{t('g3ExportPdf')}</button>
      </G3Head>
      <Status loading={decks.loading || cards.loading} error={decks.error ?? cards.error} />
      {!decks.loading && !cards.loading && !decks.error && !cards.error && (!groups.length ? <div className="card"><Empty title={t('noCards')} /></div> : (
        <div className="stack">
          <label className="check g3-all"><input type="checkbox" checked={everything} onChange={() => setPicked(everything ? new Set() : new Set(all.map((c) => c.id)))} />{t('g3SelectAll')} <bdi>({picked.size}/{all.length})</bdi></label>
          {groups.map(({ d, own }) => (
            <section key={d.id} className="card g3-xcard">
              <div className="card-head"><h2>{d.name}<NIcon name="cards" size={18} className="ico" aria-hidden /></h2></div>
              <ul className="list">{own.map((c) => (
                <li key={c.id} className="row g3-xrow">
                  <label className="g3-xpick">
                    <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                    <span className="row-main"><span className="row-title" dir="auto">{c.front.replace(/\$\$?/g, '')}</span><span className="row-sub" dir="auto">{subjects.nameOf(d.subjectId)} · {d.name}</span></span>
                  </label>
                  <button type="button" className="text-btn" onClick={async () => { if (!await saveCardImage(c, dir, { q: t('eQuestion'), a: t('eAnswer') })) toast('errGeneric', true); }}><NIcon name="download" size={16} aria-hidden />{t('g3Image')}</button>
                </li>
              ))}</ul>
            </section>
          ))}
        </div>
      ))}
    </div>
  );
}
