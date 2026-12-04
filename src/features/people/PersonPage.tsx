import { useNavigate, useParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import { BackLink, PageHead } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { PersonBody } from './Person';

/** صفحة كاملة لملف عضو: يصل إليها المشرف من إدارة الدفعة. */
export default function PersonPage() {
  const { uid = '' } = useParams();
  const { t } = usePrefs();
  const { can } = useSession();
  const go = useNavigate();
  return (
    <section className="person-page">
      <BackLink to={can('members') ? '/admin?tab=members' : '/'} />
      <PageHead title={t('personTitle')} />
      <div className="card pad"><PersonBody key={uid} person={{ uid, name: '' }} onClose={() => go(-1)} /></div>
    </section>
  );
}
