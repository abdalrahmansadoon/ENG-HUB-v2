import { Check, FileText, Trash2, X } from '../../ui/brandIcons';
import { ViewLink } from '../viewer/ViewerProvider';
import type { Answer, Question } from '../../data/types';
import type { Key } from '../../lib/i18n';
import { isText, MAX_FILES, picked, toggle, typeOf } from '../../lib/quiz';
import { spokenName } from '../../lib/math';
import { usePrefs } from '../../ui/prefs';
import UploadField from '../../ui/UploadField';
import RichText from '../notes/RichText';

export const typeKeys: Record<ReturnType<typeof typeOf>, Key> = {
  single: 'qtSingle', multi: 'qtMulti', truefalse: 'qtTruefalse', short: 'qtShort', long: 'qtLong', numeric: 'qtNumeric', file: 'qtFile',
};

/** نصوص خيارات السؤال، وصح/خطأ ثابتة. */
export function useOptions() {
  const { t } = usePrefs();
  return (q: Question) => (typeOf(q) === 'truefalse' ? [t('isTrue'), t('isFalse')] : q.options);
}

/** حرف الخيار: أ ب ج د في العربية وA B C D في الإنجليزية. */
export function useLetters() {
  const { lang } = usePrefs();
  const list = lang === 'ar' ? ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي'] : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
  return (i: number) => list[i] ?? String(i + 1);
}

/** دون رقم عند السؤال الواحد في اختبار الملف. */
export function Prompt({ question, n }: { question: Question; n?: number }) {
  const { t } = usePrefs();
  return (
    <>
      <div className="q-text">{n && <bdi className="q-num">{n}</bdi>}<RichText text={question.text} /></div>
      {question.code && <pre className="code-block" dir="ltr" tabIndex={0} aria-label={t('code')}><code>{question.code}</code></pre>}
      {question.imageUrl && <img src={question.imageUrl} alt={`${t('question')} ${n ?? 1}`} />}
    </>
  );
}

export interface Files { urls: string[]; names: string[]; slots: number[] }
export const noFiles: Files = { urls: [], names: [], slots: [] };
export const addFile = (f: Files, slot: number, url: string, name: string): Files =>
  ({ urls: [...f.urls, url], names: [...f.names, name.slice(0, 120)], slots: [...f.slots, slot] });
const dropFile = (f: Files, at: number): Files => {
  const keep = <T,>(list: T[]) => list.filter((_, i) => i !== at);
  return { urls: keep(f.urls), names: keep(f.names), slots: keep(f.slots) };
};

/** ملفات سؤال واحد. بدون onRemove للعرض فقط. */
export function FileList({ files, slot, onRemove }: { files: Files; slot: number; onRemove?(next: Files): void }) {
  const { t } = usePrefs();
  const mine = files.urls.flatMap((url, i) => (files.slots[i] === slot ? [{ url, i }] : []));
  if (!mine.length) return null;
  return (
    <ul className="attach-list">{mine.map(({ url, i }) => (
      <li key={url}>
        <ViewLink url={url} name={files.names[i]}><FileText size={18} aria-hidden /><bdi>{files.names[i]}</bdi></ViewLink>
        {onRemove && <button type="button" className="icon-btn plain danger" aria-label={`${t('removeLink')}: ${files.names[i]}`} onClick={() => onRemove(dropFile(files, i))}><Trash2 size={16} aria-hidden /></button>}
      </li>
    ))}</ul>
  );
}

interface InputProps {
  question: Question; slot: number; answer: Answer; onChange(answer: Answer): void; disabled?: boolean;
  files: Files; onFiles(change: (old: Files) => Files): void; onBusy(busy: boolean): void; allowFiles: boolean;
}

export function AnswerInput({ question, slot, answer, onChange, disabled, files, onFiles, onBusy, allowFiles }: InputProps) {
  const { t } = usePrefs();
  const options = useOptions()(question);
  const letter = useLetters();
  const type = typeOf(question);
  if (!isText(type)) {
    const many = type === 'multi';
    return (
      <>
        {many && <p className="muted">{t('qtMulti')}</p>}
        {options.map((o, i) => (
          <label key={i} className="answer">
            <input type={many ? 'checkbox' : 'radio'} name={`q${slot}`} disabled={disabled} checked={many ? picked(answer, i) : answer === i}
              aria-label={spokenName(o)}
              onChange={() => onChange(many ? toggle(answer, i) : i)} />
            <span className="opt-key" aria-hidden="true">{letter(i)}</span>
            <span className="opt-text" dir="auto"><RichText inline text={o} /></span>
          </label>
        ))}
      </>
    );
  }
  const value = typeof answer === 'string' ? answer : '';
  return (
    <>
      {type === 'short' && <input dir="auto" maxLength={300} disabled={disabled} aria-label={t('yourAnswerText')} placeholder={t('typeAnswer')} value={value} onChange={(e) => onChange(e.target.value)} />}
      {type === 'numeric' && <input dir="ltr" inputMode="decimal" maxLength={40} disabled={disabled} aria-label={t('yourAnswerText')} aria-describedby={`hint${slot}`} value={value} onChange={(e) => onChange(e.target.value)} />}
      {type === 'numeric' && <p className="muted" id={`hint${slot}`}>{t('typeNumber')}</p>}
      {(type === 'long' || type === 'file') && <textarea rows={type === 'long' ? 7 : 3} dir="auto" maxLength={5000} disabled={disabled}
        aria-label={t(type === 'long' ? 'yourAnswerText' : 'solutionComment')} placeholder={t(type === 'long' ? 'typeAnswer' : 'solutionComment')} value={value} onChange={(e) => onChange(e.target.value)} />}
      {type === 'file' && allowFiles && (
        <>
          <FileList files={files} slot={slot} onRemove={disabled ? undefined : (next) => onFiles(() => next)} />
          {!disabled && files.urls.length < MAX_FILES && <UploadField label={t('solutionFiles')} accept="image/*,application/pdf" onBusy={onBusy}
            onUploaded={(url, name) => onFiles((old) => addFile(old, slot, url, name))} />}
        </>
      )}
    </>
  );
}

/** إجابة مسلّمة، مع الصواب والخطأ حين يتاح المفتاح. */
export function AnswerShow({ question, slot, answer, correct, files, own }: { question: Question; slot: number; answer: Answer; correct?: Answer; files: Files; own: boolean }) {
  const { t } = usePrefs();
  const options = useOptions()(question);
  const letter = useLetters();
  const type = typeOf(question);
  if (!isText(type)) {
    const has = (value: Answer | undefined, i: number) => (type === 'multi' ? picked(value ?? -1, i) : value === i);
    return (
      <>
        {options.map((o, i) => {
          const chosen = has(answer, i);
          const state = correct === undefined ? (chosen ? 'chosen' : '') : has(correct, i) ? 'right' : chosen ? 'wrong' : '';
          return (
            <p key={i} className={`answer ${state}`}>
              <span className="opt-key" aria-hidden="true">{state === 'right' ? <Check size={16} /> : state === 'wrong' ? <X size={16} /> : letter(i)}</span>
              <span className="opt-text" dir="auto"><RichText inline text={o} /></span>
              {state === 'right' && <span className="sr">{t('correct')}</span>}
              {state === 'wrong' && <span className="sr">{t('wrongAnswer')}</span>}
              {chosen ? <span className="opt-label">{t(own ? 'dRsYour' : 'studentAnswer')}</span> : state === 'right' ? <span className="opt-label">{t('dRsRightLbl')}</span> : null}
            </p>
          );
        })}
        {answer === -1 && <p className="muted">{t(own ? 'noAnswerGiven' : 'noAnswerAdmin')}</p>}
      </>
    );
  }
  const text = typeof answer === 'string' ? answer.trim() : '';
  return (
    <>
      {text ? <div className="given"><span>{t(own ? 'yourAnswerText' : 'studentAnswer')}</span><p dir="auto">{text}</p></div>
        : !files.slots.includes(slot) && <p className="muted">{t(own ? 'noAnswerGiven' : 'noAnswerAdmin')}</p>}
      <FileList files={files} slot={slot} />
      {correct !== undefined && String(correct).trim() !== '' && <div className="given right"><span>{t('correct')}</span><p dir="auto">{String(correct).split(/[\n|]/).filter(Boolean).join(' / ')}</p></div>}
    </>
  );
}
