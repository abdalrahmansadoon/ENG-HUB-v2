import { Check, Copy } from '../../ui/brandIcons';
import { Fragment, useState } from 'react';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';
import { parseBlocks, parseInline } from '../../lib/markdown';
import RichText from '../notes/RichText';

function Inline({ text }: { text: string }) {
  return <>{parseInline(text).map((s, i) => {
    switch (s.type) {
      case 'b': return <strong key={i}><Inline text={s.value} /></strong>;
      case 'i': return <em key={i}><Inline text={s.value} /></em>;
      case 'code': return <code key={i} dir="ltr">{s.value}</code>;
      case 'math': return <RichText key={i} inline text={`$${s.value}$`} />;
      case 'mathblock': return <RichText key={i} text={`$$${s.value}$$`} />;
      default: return <Fragment key={i}>{s.value.split('\n').map((line, j) => <Fragment key={j}>{j > 0 && <br />}{line}</Fragment>)}</Fragment>;
    }
  })}</>;
}

/** كتلة كود بزر نسخ يظهر عليها. */
function Code({ text }: { text: string }) {
  const { t } = usePrefs();
  const { toast } = useFeedback();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { toast('errGeneric', true); }
  };
  return (
    <div className="ai-code-wrap">
      <button type="button" className="ai-code-copy" aria-label={t('aiCopyCode')} title={t('aiCopyCode')} onClick={() => void copy()}>{done ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}</button>
      <pre dir="ltr" className="ai-code" tabIndex={0}><code>{text}</code></pre>
    </div>
  );
}

/** إجابة نبراس منسقة: عناوين وقوائم وكود ومعادلات، دون HTML خام. */
export default function Markdown({ text }: { text: string }) {
  return (
    <div className="ai-md">
      {parseBlocks(text).map((b, i) => {
        switch (b.type) {
          case 'h': return <h4 key={i} dir="auto" className={`ai-h ai-h${b.level}`}><Inline text={b.text} /></h4>;
          case 'ul': return <ul key={i} dir="auto">{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ul>;
          case 'ol': return <ol key={i} dir="auto">{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ol>;
          case 'code': return <Code key={i} text={b.text} />;
          case 'quote': return <blockquote key={i} dir="auto"><Inline text={b.text} /></blockquote>;
          case 'math': return <RichText key={i} text={`$$${b.text}$$`} />;
          case 'hr': return <hr key={i} />;
          default: return <p key={i} dir="auto"><Inline text={b.text} /></p>;
        }
      })}
    </div>
  );
}
