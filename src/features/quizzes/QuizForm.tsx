import { ArrowDown, ArrowUp, Plus, Trash2 } from '../../ui/brandIcons';
import { useRef, useState } from 'react';
import { useCollection, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW, type Data } from '../../data/store';
import type { AnswerKey, Item, Question, QuestionType, Quiz, QuizMode, QuizPaper, Reveal } from '../../data/types';
import { clockKey, toKey } from '../../lib/dates';
import { accepted, isManual, MAX_ATTEMPTS, parseNumber, picked, round, toggle, typeOf } from '../../lib/quiz';
import { byLecture } from '../../lib/lectures';
import { safeUrl } from '../../lib/video';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Field, Form, Select } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import UploadField from '../../ui/UploadField';
import { useSubjects } from '../useSubjects';
import { typeKeys } from './QuestionView';

interface Draft {
  key: number; type: QuestionType; text: string; imageUrl: string; options: string[];
  /** إجابة الاختيار الواحد وصح/خطأ */
  correct: number;
  /** قناع الإجابات الصحيحة لعدة اختيارات */
  mask: number;
  /** الإجابات المقبولة أو الرقم */
  accept: string; tolerance: string;
  marks: string; code: string; explanation: string; level: '' | NonNullable<Question['level']>; tags: string;
}
let nextKey = 0;
const blank = (): Draft => ({ key: ++nextKey, type: 'single', text: '', imageUrl: '', options: ['', ''], correct: 0, mask: 0, accept: '', tolerance: '', marks: '1', code: '', explanation: '', level: '', tags: '' });

function draftOf(q: Question, i: number, key?: AnswerKey): Draft {
  const type = typeOf(q);
  const answer = key?.answers[i];
  return {
    ...blank(), type, text: q.text, imageUrl: q.imageUrl, options: q.options.length ? q.options : ['', ''],
    correct: typeof answer === 'number' && type !== 'multi' ? Math.max(answer, 0) : 0,
    mask: typeof answer === 'number' && type === 'multi' ? Math.max(answer, 0) : 0,
    accept: typeof answer === 'string' ? answer : '', tolerance: key?.tolerance?.[i] ? String(key.tolerance[i]) : '',
    marks: String(q.marks ?? 1), code: q.code ?? '', explanation: key?.explanations?.[i] ?? '', level: q.level ?? '', tags: (q.tags ?? []).join('، '),
  };
}

const hasChoices = (type: QuestionType) => type === 'single' || type === 'multi';
const marksValue = (d: Draft) => parseNumber(d.marks);
function invalid(d: Draft) {
  const marks = marksValue(d);
  if (!d.text.trim() || !(marks > 0 && marks <= 100)) return true;
  if (hasChoices(d.type) && d.options.some((o) => !o.trim())) return true;
  if (d.type === 'multi') return !d.options.some((_, i) => picked(d.mask, i));
  if (d.type === 'short') return !accepted(d.accept).length;
  if (d.type === 'numeric') return Number.isNaN(parseNumber(d.accept)) || (d.tolerance.trim() !== '' && !(parseNumber(d.tolerance) >= 0));
  return false;
}
function questionOf(d: Draft): Question {
  const tags = d.tags.split(/[,،]/).map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 8);
  const marks = round(marksValue(d));
  return {
    text: d.text.trim(), imageUrl: d.imageUrl, options: hasChoices(d.type) ? d.options.map((o) => o.trim()) : [],
    ...(d.type !== 'single' ? { type: d.type } : {}), ...(marks !== 1 ? { marks } : {}),
    ...(d.code.trim() ? { code: d.code.replace(/\s+$/, '') } : {}), ...(d.level ? { level: d.level } : {}), ...(tags.length ? { tags } : {}),
  };
}
const answerOf = (d: Draft) => (d.type === 'multi' ? d.mask : d.type === 'single' || d.type === 'truefalse' ? d.correct : isManual(d.type) ? '' : d.accept.trim());

const toInput = (ms?: number) => (ms ? `${toKey(new Date(ms))}T${clockKey(ms)}` : '');
const fromInput = (value: string) => (value ? new Date(value).getTime() || 0 : 0);
const whole = (value: string, max: number) => Math.min(max, Math.max(0, Math.round(parseNumber(value) || 0)));

interface Props { subjectId: string; quiz?: Quiz; answerKey?: AnswerKey; paper?: QuizPaper; onClose(): void }

export default function QuizForm({ subjectId: initial, quiz: existing, answerKey, paper, onClose }: Props) {
  const store = useStore();
  const { isAdmin, staff, can, rules5, rules5Old } = useSession();
  const log = useLog();
  const { t } = usePrefs();
  const { run, toast } = useFeedback();
  const subjects = useSubjects();
  const [title, setTitle] = useState(existing?.title ?? '');
  const [subjectId, setSubject] = useState(initial);
  const [kind, setKind] = useState<'mcq' | 'pdf'>(existing?.kind ?? 'mcq');
  const [pdfUrl, setPdf] = useState(paper?.pdfUrl ?? existing?.pdfUrl ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [itemIds, setItems] = useState(existing?.itemIds ?? []);
  const [set, setSet] = useState({
    mode: existing?.mode ?? ('exam' as QuizMode), duration: String(existing?.duration ?? 0), opensAt: toInput(existing?.opensAt), closesAt: toInput(existing?.closesAt),
    attempts: existing?.attempts ?? 1, shuffle: existing?.shuffle ?? false, reveal: existing?.reveal ?? ('submit' as Reveal), pass: String(existing?.pass ?? 0),
    total: String(existing?.kind === 'pdf' ? existing.total ?? 10 : 10),
  });
  const change = (next: Partial<typeof set>) => setSet((old) => ({ ...old, ...next }));
  const [questions, setQuestions] = useState<Draft[]>(() => (paper?.questions.length ? paper.questions.map((q, i) => draftOf(q, i, answerKey)) : [blank()]));
  const [uploads, setUploads] = useState(0);
  const busy = (b: boolean) => setUploads((n) => n + (b ? 1 : -1));
  const patch = (key: number, next: Partial<Draft>) => setQuestions((all) => all.map((q) => (q.key === key ? { ...q, ...next } : q)));
  const move = (at: number, by: number) => setQuestions((all) => { const next = [...all]; [next[at], next[at + by]] = [next[at + by], next[at]]; return next; });
  const items = useCollection<Item>(subjectId ? 'items' : null, { where: ['subjectId', '==', subjectId] });
  const lectures = items.data.filter((i) => i.category === 'lectures').sort(byLecture);
  const [bad, setBad] = useState(0);
  const fields = useRef(new Map<number, HTMLTextAreaElement>());
  const types = (Object.keys(typeKeys) as QuestionType[]).filter((type) => rules5 || !isManual(type));

  const scope = !isAdmin && staff?.subjects.length ? staff.subjects : null;
  const subjectChoices = scope ? subjects.data.filter((s) => scope.includes(s.id)) : subjects.data;

  const save = async () => {
    if (!can('quizzes', subjectId)) { toast('pickScope', true); return; }
    const mcq = kind === 'mcq';
    const wrong = mcq ? questions.findIndex(invalid) : -1;
    setBad(wrong < 0 ? 0 : questions[wrong].key);
    if (!title.trim() || wrong >= 0) {
      toast('quizInvalid', true);
      if (wrong >= 0) fields.current.get(questions[wrong].key)?.focus();
      return;
    }
    const url = safeUrl(pdfUrl);
    if (!mcq && !url) { toast('errUrl', true); return; }
    const opensAt = fromInput(set.opensAt);
    const closesAt = fromInput(set.closesAt);
    if (opensAt && closesAt && closesAt <= opensAt) { toast('errWindow', true); return; }
    if (rules5 && set.reveal === 'end' && !closesAt) { toast('errRevealEnd', true); return; }
    const duration = whole(set.duration, 600);
    // المؤقت والمجدول تُحفظ أسئلتهما في مستند لا يُقرأ قبل وقته.
    const guarded = rules5 && (duration > 0 || opensAt > 0);
    const list = mcq ? questions.map(questionOf) : [];
    const id = existing?.id ?? store.newId();
    const quiz: Data = {
      title: title.trim(), subjectId, kind, pdfUrl: mcq || guarded ? '' : url, published: existing?.published ?? false,
      ...(existing ? {} : { createdAt: NOW }),
      questions: guarded ? [] : list,
      description: description.trim(), itemIds: itemIds.filter((i) => lectures.some((l) => l.id === i)),
      count: mcq ? list.length : 1,
      total: mcq ? round(questions.reduce((n, q) => n + marksValue(q), 0)) : Math.min(1000, Math.max(1, round(parseNumber(set.total) || 10))),
      guarded,
      ...(rules5 ? { mode: set.mode, duration, opensAt, closesAt, attempts: set.attempts, shuffle: set.shuffle, reveal: set.reveal, pass: whole(set.pass, 100) } : {}),
    };
    const key: Data = {
      answers: mcq ? questions.map(answerOf) : [''],
      explanations: mcq ? questions.map((q) => q.explanation.trim()) : [],
      tolerance: mcq ? questions.map((q) => (q.type === 'numeric' ? parseNumber(q.tolerance) || 0 : 0)) : [],
    };
    // الأسئلة ومفتاح الإجابة يُكتبان معاً أو لا يُكتب شيء.
    const entries: [string, Data][] = [[`quizzes/${id}`, quiz], [`quizzes/${id}/private/key`, key]];
    if (guarded) entries.push([`quizzes/${id}/private/paper`, { questions: list, pdfUrl: mcq ? '' : url }]);
    const ok = await run(async () => {
      await store.setMany(entries, { merge: Boolean(existing) });
      if (!guarded && existing?.guarded) await store.remove(`quizzes/${id}/private/paper`);
    }, existing ? 'saved' : 'savedDraft');
    if (ok) { log('quiz.save', title.trim()); onClose(); }
  };

  return (
    <Dialog title={t(existing ? 'editQuiz' : 'newQuiz')} onClose={onClose} className="wide">
      <Form onSubmit={save} submitLabel={t('save')} disabled={uploads > 0}>
        <Field label={t('title')}><input required maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="two">
          <Field label={t('subject')}><Select value={subjectId} onChange={(e) => setSubject(e.target.value)}><option value="">{scope ? t('chooseSubject') : t('general')}</option>{subjectChoices.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}</Select></Field>
          <Field label={t('quizType')}><Select value={kind} onChange={(e) => setKind(e.target.value as 'mcq' | 'pdf')}><option value="mcq">{t('questionsKind')}</option><option value="pdf">{t('pdf')}</option></Select></Field>
        </div>
        <Field label={t('description')} hint={t('optional')}><textarea rows={2} maxLength={2000} dir="auto" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        {kind === 'pdf' && (
          <>
            <Field label={t('link')}><input type="url" dir="ltr" placeholder="https://" value={pdfUrl} onChange={(e) => setPdf(e.target.value)} /></Field>
            <UploadField label={t('orUpload')} accept="application/pdf" only="raw" onBusy={busy} onUploaded={setPdf} />
            <Field label={t('totalMarks')}><input inputMode="decimal" dir="ltr" value={set.total} onChange={(e) => change({ total: e.target.value })} /></Field>
          </>
        )}
        <details className="settings-box" open={Boolean(existing?.duration || existing?.opensAt || existing?.closesAt) || undefined}>
          <summary>{t('quizSettings')}</summary>
          {rules5 ? (
            <>
              <div className="two">
                <Field label={t('quizMode')}><Select value={set.mode} onChange={(e) => {
                  const mode = e.target.value as QuizMode;
                  // التدريب يعاد كثيراً وتظهر إجاباته فوراً.
                  change(mode === 'practice' ? { mode, attempts: MAX_ATTEMPTS, reveal: 'submit' } : { mode, ...(set.mode === 'practice' ? { attempts: 1 } : {}) });
                }}>
                  <option value="exam">{t('modeExam')}</option><option value="practice">{t('modePractice')}</option><option value="assignment">{t('modeAssignment')}</option>
                </Select></Field>
                <Field label={t('attemptsAllowed')}><Select value={String(set.attempts)} onChange={(e) => change({ attempts: Number(e.target.value) })}>
                  {Array.from({ length: MAX_ATTEMPTS }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select></Field>
              </div>
              {set.mode === 'practice' && <p className="muted">{t('practiceHint')}</p>}
              <div className="two">
                <Field label={t('durationMin')} hint={t('zeroNoTimer')}><input type="number" min={0} max={600} dir="ltr" value={set.duration} onChange={(e) => change({ duration: e.target.value })} /></Field>
                <Field label={t('passMark')}><input type="number" min={0} max={100} dir="ltr" value={set.pass} onChange={(e) => change({ pass: e.target.value })} /></Field>
              </div>
              <div className="two">
                <Field label={t('opensAtLabel')} hint={t('optional')}><input type="datetime-local" value={set.opensAt} onChange={(e) => change({ opensAt: e.target.value })} /></Field>
                <Field label={t('closesAtLabel')} hint={t('optional')}><input type="datetime-local" value={set.closesAt} onChange={(e) => change({ closesAt: e.target.value })} /></Field>
              </div>
              {kind === 'mcq' && <Field label={t('revealLabel')}><Select value={set.reveal} onChange={(e) => change({ reveal: e.target.value as Reveal })}>
                <option value="submit">{t('revealSubmit')}</option><option value="end">{t('revealEnd')}</option><option value="never">{t('revealNever')}</option></Select></Field>}
              {kind === 'mcq' && set.reveal === 'submit' && set.attempts > 1 && <p className="muted">{t('revealManyHint')}</p>}
              {kind === 'mcq' && <label className="check"><input type="checkbox" checked={set.shuffle} onChange={(e) => change({ shuffle: e.target.checked })} /><span>{t('shuffleQuestions')}</span></label>}
            </>
          ) : <p className="notice">{t(rules5Old ? 'rules5Admin' : 'needsOnline')}</p>}
          {lectures.length > 0 && <fieldset className="pick-list">
            <legend>{t('relatedLectures')}</legend>
            {lectures.map((l) => <label key={l.id} className="check"><input type="checkbox" checked={itemIds.includes(l.id)}
              onChange={(e) => setItems(e.target.checked ? [...itemIds, l.id] : itemIds.filter((i) => i !== l.id))} /><span dir="auto">{l.title}</span></label>)}
          </fieldset>}
        </details>
        {kind === 'mcq' && (
          <>
            <p className="muted"><bdi>{t('eqHint')}</bdi></p>
            {questions.map((q, n) => (
              <fieldset key={q.key} aria-invalid={bad === q.key || undefined}>
                <legend>{t('question')} {n + 1}</legend>
                <div className="type-row">
                  <Field label={t('qType')}><Select value={q.type} onChange={(e) => patch(q.key, { type: e.target.value as QuestionType, correct: 0 })}>
                    {types.map((type) => <option key={type} value={type}>{t(typeKeys[type])}</option>)}</Select></Field>
                  <Field label={t('mark')}><input inputMode="decimal" dir="ltr" value={q.marks} onChange={(e) => patch(q.key, { marks: e.target.value })} /></Field>
                </div>
                <textarea ref={(el) => { if (el) fields.current.set(q.key, el); else fields.current.delete(q.key); }} rows={2} maxLength={2000} dir="auto"
                  aria-label={`${t('question')} ${n + 1}`} placeholder={`${t('question')} ${n + 1}`} value={q.text} onChange={(e) => patch(q.key, { text: e.target.value })} />
                <UploadField label={`${t('image')} (${t('optional')})`} accept="image/*" only="image" onBusy={busy} onUploaded={(url) => patch(q.key, { imageUrl: url })} />
                {q.imageUrl && <><img src={q.imageUrl} alt={t('image')} className="thumb" /><button type="button" className="text-btn danger" onClick={() => patch(q.key, { imageUrl: '' })}>{t('removeImage')}</button></>}
                {hasChoices(q.type) && (
                  <>
                    <p className="muted">{t(q.type === 'multi' ? 'pickAll' : 'pickCorrect')}</p>
                    {q.options.map((o, i) => (
                      <div key={i} className="option-edit">
                        <label className="option-correct"><input type={q.type === 'multi' ? 'checkbox' : 'radio'} name={`correct-${q.key}`} checked={q.type === 'multi' ? picked(q.mask, i) : q.correct === i}
                          onChange={() => patch(q.key, q.type === 'multi' ? { mask: Math.max(Number(toggle(q.mask, i)), 0) } : { correct: i })} aria-label={`${t('correct')}: ${t('option')} ${i + 1}`} /></label>
                        <input maxLength={300} dir="auto" aria-label={`${t('option')} ${i + 1}`} placeholder={`${t('option')} ${i + 1}`} value={o}
                          onChange={(e) => patch(q.key, { options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} />
                        {q.options.length > 2 && <button type="button" className="icon-btn" aria-label={`${t('removeOption')} ${i + 1}`}
                          onClick={() => patch(q.key, {
                            options: q.options.filter((_, j) => j !== i), correct: q.correct === i ? 0 : q.correct - (q.correct > i ? 1 : 0),
                            // تنزاح بتات الاختيارات التالية للمحذوف.
                            mask: (q.mask & ((1 << i) - 1)) | ((q.mask >> (i + 1)) << i),
                          })}><Trash2 size={16} aria-hidden /></button>}
                      </div>
                    ))}
                    {q.options.length < 6 && <button type="button" className="text-btn start" onClick={() => patch(q.key, { options: [...q.options, ''] })}>{t('addOption')}</button>}
                  </>
                )}
                {q.type === 'truefalse' && <div className="two" role="radiogroup" aria-label={t('correct')}>
                  {(['isTrue', 'isFalse'] as const).map((label, i) => <label key={label} className="check"><input type="radio" name={`correct-${q.key}`} checked={q.correct === i} onChange={() => patch(q.key, { correct: i })} /><span>{t(label)}</span></label>)}
                </div>}
                {q.type === 'short' && <Field label={t('acceptedAnswers')}><textarea rows={2} maxLength={600} dir="auto" value={q.accept} onChange={(e) => patch(q.key, { accept: e.target.value })} /></Field>}
                {q.type === 'numeric' && <div className="two">
                  <Field label={t('numericAnswer')}><input inputMode="decimal" dir="ltr" maxLength={40} value={q.accept} onChange={(e) => patch(q.key, { accept: e.target.value })} /></Field>
                  <Field label={t('tolerance')} hint={t('optional')}><input inputMode="decimal" dir="ltr" maxLength={20} value={q.tolerance} onChange={(e) => patch(q.key, { tolerance: e.target.value })} /></Field>
                </div>}
                {isManual(q.type) && <p className="muted">{t('manualHint')}</p>}
                <details className="extras" open={Boolean(q.code || q.explanation) || undefined}>
                  <summary>{t('questionExtras')}</summary>
                  <Field label={t('code')}><textarea rows={3} maxLength={3000} dir="ltr" spellCheck={false} className="code-input" value={q.code} onChange={(e) => patch(q.key, { code: e.target.value })} /></Field>
                  <Field label={t('explanation')}><textarea rows={2} maxLength={2000} dir="auto" value={q.explanation} onChange={(e) => patch(q.key, { explanation: e.target.value })} /></Field>
                  <div className="two">
                    <Field label={t('difficulty')}><Select value={q.level} onChange={(e) => patch(q.key, { level: e.target.value as Draft['level'] })}>
                      <option value="">{t('noLevel')}</option><option value="easy">{t('dfEasy')}</option><option value="medium">{t('dfMedium')}</option><option value="hard">{t('dfHard')}</option></Select></Field>
                    <Field label={t('tags')} hint={t('tagsHint')}><input maxLength={200} dir="auto" value={q.tags} onChange={(e) => patch(q.key, { tags: e.target.value })} /></Field>
                  </div>
                </details>
                {questions.length > 1 && <div className="question-tools">
                  <button type="button" className="icon-btn" disabled={n === 0} aria-label={`${t('moveUp')}: ${t('question')} ${n + 1}`} onClick={() => move(n, -1)}><ArrowUp size={18} aria-hidden /></button>
                  <button type="button" className="icon-btn" disabled={n === questions.length - 1} aria-label={`${t('moveDown')}: ${t('question')} ${n + 1}`} onClick={() => move(n, 1)}><ArrowDown size={18} aria-hidden /></button>
                  <button type="button" className="text-btn danger" onClick={() => setQuestions(questions.filter((x) => x.key !== q.key))}>{t('removeQuestion')}</button>
                </div>}
              </fieldset>
            ))}
            {questions.length < 50 && <button type="button" className="btn" onClick={() => setQuestions([...questions, { ...blank(), type: questions[questions.length - 1].type }])}><Plus size={16} aria-hidden />{t('addQuestion')}</button>}
          </>
        )}
      </Form>
    </Dialog>
  );
}
