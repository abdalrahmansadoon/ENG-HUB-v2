import { BookPlus, ClipboardPlus, ListPlus, Megaphone, Plus } from '../ui/brandIcons';
import { lazy, Suspense, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSession } from '../data/context';
import { Dialog } from '../ui/kit';
import { usePrefs } from '../ui/prefs';
import { savedTerm } from './subjects/terms';
import { useSubjects } from './useSubjects';

const TaskForm = lazy(() => import('./tasks/TaskForm'));
const QuizForm = lazy(() => import('./quizzes/QuizForm'));
const SubjectForm = lazy(() => import('./subjects/SubjectForm'));
const AnnouncementForm = lazy(() => import('./announcements/AnnouncementForm'));

type Choice = 'menu' | 'own' | 'task' | 'quiz' | 'subject' | 'announcement';

/** المادة الجديدة تُضاف آخر ترتيب الترم المختار. */
function NewSubject({ onClose }: { onClose(): void }) {
  const subjects = useSubjects();
  const [year, term] = savedTerm();
  if (subjects.loading) return null;
  return <SubjectForm year={year} term={term} order={Math.max(0, ...subjects.data.map((s) => s.order)) + 1} onClose={onClose} />;
}

/** زر الإضافة السريعة لمن يملك صلاحية إضافة، من أي صفحة. */
export default function QuickAdd({ className = 'btn primary small' }: { className?: string }) {
  const { t } = usePrefs();
  const { isAdmin, can, rules2, rules3 } = useSession();
  const [open, setOpen] = useState<Choice | null>(null);
  const close = () => setOpen(null);
  const choices = [
    // مهمة خاصة يضيفها أي عضو لنفسه.
    rules2 && (['own', 'personalTask', ListPlus] as const),
    can('tasks') && (['task', 'newTask', ListPlus] as const),
    can('quizzes') && (['quiz', 'newQuiz', ClipboardPlus] as const),
    isAdmin && (['subject', 'addSubject', BookPlus] as const),
    rules3 && can('announce') && (['announcement', 'newAnnouncement', Megaphone] as const),
  ].filter((x) => x !== false);
  if (!choices.length) return null;
  return (
    <>
      <button className={className} aria-label={t('quickAdd')} aria-haspopup="dialog" onClick={() => setOpen('menu')}><span aria-hidden="true">{t('add')}</span><Plus size={20} aria-hidden /></button>
      {/* النوافذ خارج الشريط العلوي حتى لا ترث تموضعه ولا دلالته. */}
      {createPortal(<>
        {open === 'menu' && (
          <Dialog title={t('quickAdd')} onClose={close}>
            <div className="menu">
              {choices.map(([choice, label, Icon]) => <button key={choice} className="btn" onClick={() => setOpen(choice)}><Icon size={20} aria-hidden />{t(label)}</button>)}
            </div>
          </Dialog>
        )}
        <Suspense fallback={null}>
          {open === 'own' && <TaskForm own onClose={close} />}
          {open === 'task' && <TaskForm onClose={close} />}
          {open === 'quiz' && <QuizForm subjectId="" onClose={close} />}
          {open === 'subject' && <NewSubject onClose={close} />}
          {open === 'announcement' && <AnnouncementForm onClose={close} />}
        </Suspense>
      </>, document.body)}
    </>
  );
}
