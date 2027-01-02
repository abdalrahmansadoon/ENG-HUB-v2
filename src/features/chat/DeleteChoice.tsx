import { Trash2, EyeOff } from '../../ui/brandIcons';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';

/** حذف رسالة أو أكثر: عندي فقط، أو عند الجميع إن كان مسموحاً لكل المحدد. */
export default function DeleteChoice({ count, all, onMe, onAll, onClose }: { count: number; all: boolean; onMe(): void; onAll(): void; onClose(): void }) {
  const { t } = usePrefs();
  return (
    <Dialog title={t(count > 1 ? 'cDeleteTitleMany' : 'cDeleteTitle')} onClose={onClose} className="g3-c-delete">
      <div className="g3-c-delete-body">
        {count > 1 && <p className="muted"><bdi>{count}</bdi> {t('cSelectedCount')}</p>}
        <button type="button" className="g3-c-delete-opt" onClick={onMe}><EyeOff size={20} aria-hidden /><span><strong>{t('cDeleteForMe')}</strong><small>{t('cDeleteForMeNote')}</small></span></button>
        {all && <button type="button" className="g3-c-delete-opt danger" onClick={onAll}><Trash2 size={20} aria-hidden /><span><strong>{t('cDeleteAll')}</strong><small>{t('cDeleteForAllNote')}</small></span></button>}
        <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
      </div>
    </Dialog>
  );
}
