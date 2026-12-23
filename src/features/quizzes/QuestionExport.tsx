import type { Question } from '../../data/types';
import ExportActions from '../../ui/ExportActions';
import RichText from '../notes/RichText';
import { Prompt, useOptions } from './QuestionView';
import { usePrefs } from '../../ui/prefs';

export default function QuestionExport({ question, number }: { question: Question; number: number }) {
  const options = useOptions()(question);
  const { t } = usePrefs();
  return <ExportActions title={`${t('question')} ${number}`} lines={[question.text, ...options, ...(question.code ? [question.code] : [])]} picture={question.imageUrl}>
    <Prompt question={question} />
    {options.length > 0 && <ol>{options.map((option, i) => <li key={i}><RichText inline text={option} /></li>)}</ol>}
  </ExportActions>;
}
