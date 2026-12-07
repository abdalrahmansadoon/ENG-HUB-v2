import { Fragment } from 'react';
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

/** إجابة المساعد منسقة: عناوين وقوائم وكود ومعادلات، دون HTML خام. */
export default function Markdown({ text }: { text: string }) {
  return (
    <div className="ai-md">
      {parseBlocks(text).map((b, i) => {
        switch (b.type) {
          case 'h': return <h4 key={i} dir="auto" className={`ai-h ai-h${b.level}`}><Inline text={b.text} /></h4>;
          case 'ul': return <ul key={i} dir="auto">{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ul>;
          case 'ol': return <ol key={i} dir="auto">{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ol>;
          case 'code': return <pre key={i} dir="ltr" className="ai-code" tabIndex={0}><code>{b.text}</code></pre>;
          case 'quote': return <blockquote key={i} dir="auto"><Inline text={b.text} /></blockquote>;
          case 'math': return <RichText key={i} text={`$$${b.text}$$`} />;
          case 'hr': return <hr key={i} />;
          default: return <p key={i} dir="auto"><Inline text={b.text} /></p>;
        }
      })}
    </div>
  );
}
