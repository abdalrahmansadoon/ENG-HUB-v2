import { Share2 } from '../../ui/brandIcons';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../data/context';
import { convRoute } from '../../lib/chat';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';
import Picker from './Picker';
import { useSend } from './send';

/** يرسل نسخة نصية (الملاحظة والبطاقة خاصتان بصاحبهما، فلا يصلح رابط إليهما). */
export default function ShareTextButton({ text, label }: { text: string; label?: string }) {
  const { t } = usePrefs();
  const { rules7 } = useSession();
  const { run } = useFeedback();
  const send = useSend();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  if (!rules7 || !text.trim()) return null;
  return (
    <>
      {label
        ? <button type="button" className="btn small" aria-haspopup="dialog" onClick={() => setOpen(true)}>{label}</button>
        : <button type="button" className="icon-btn" aria-label={t('cShare')} title={t('cShare')} aria-haspopup="dialog" onClick={() => setOpen(true)}><Share2 size={18} aria-hidden /></button>}
      {open && <Picker title={t('cShareTo')} onClose={() => setOpen(false)} onPick={async (conv) => {
        setOpen(false);
        if (await run(() => send(conv.path, { text: text.trim().slice(0, 2000) }), 'cSentTo')) navigate(convRoute(conv.kind, conv.id));
      }} />}
    </>
  );
}
