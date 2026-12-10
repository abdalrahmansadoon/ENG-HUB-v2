import { Share2 } from '../../ui/brandIcons';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../data/context';
import { convRoute, isRef } from '../../lib/chat';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';
import Picker from './Picker';
import { useSend } from './send';

/** يرسل بطاقة تفتح هذه المهمة أو المحاضرة أو الاختبار من داخل المحادثة. */
export default function ShareButton({ to, title }: { to: string; title: string }) {
  const { t } = usePrefs();
  const { rules7 } = useSession();
  const { run } = useFeedback();
  const send = useSend();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  if (!rules7 || !isRef(to)) return null;
  return (
    <>
      <button type="button" className="icon-btn" aria-label={t('cShare')} title={t('cShare')} aria-haspopup="dialog" onClick={() => setOpen(true)}><Share2 size={18} aria-hidden /></button>
      {open && <Picker title={t('cShareTo')} onClose={() => setOpen(false)} onPick={async (conv) => {
        setOpen(false);
        if (await run(() => send(conv.path, { text: '', ref: to, refTitle: title.slice(0, 140) }), 'cSentTo')) navigate(convRoute(conv.kind, conv.id));
      }} />}
    </>
  );
}
