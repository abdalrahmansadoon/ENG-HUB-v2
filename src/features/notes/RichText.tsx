import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { splitMath } from '../../lib/math';

type Katex = typeof import('katex').default;
let loading: Promise<Katex> | null = null;
// مكتبة المعادلات كبيرة: تُحمّل عند أول معادلة فقط.
const loadKatex = () => (loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')])
  .then(([module]) => module.default)
  .catch((error) => { loading = null; throw error; }));

/** تنسيق خفيف داخل النص العادي: **غامق** و __تسطير__ و *مائل* (المعادلات تُقسَّم قبله فلا تتأثر). */
const MARKS = /\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|(?<![\w*])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![\w*])/g;
function marked(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKS)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[1] ? <strong key={m.index}>{m[1]}</strong> : m[2] ? <u key={m.index}>{m[2]}</u> : <em key={m.index}>{m[3]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.map((n, i) => <Fragment key={i}>{n}</Fragment>);
}

/** نص عادي تتخلله معادلات LaTeX. `inline` داخل عناصر لا تقبل الكتل، كخيارات الأسئلة. */
export default function RichText({ text, inline }: { text: string; inline?: boolean }) {
  const parts = splitMath(text);
  const math = parts.some((p) => p.type !== 'text');
  const [katex, setKatex] = useState<Katex | null>(null);
  useEffect(() => {
    let alive = true;
    if (math) loadKatex().then((k) => { if (alive) setKatex(() => k); }).catch((e) => console.error(e));
    return () => { alive = false; };
  }, [math]);
  const Box = inline ? 'span' : 'div';
  return (
    <Box className="rich" dir="auto">
      {parts.map((p, i) => {
        if (p.type === 'text') return <span key={i}>{marked(p.value)}</span>;
        const block = p.type === 'block';
        if (!katex) return <code key={i} dir="ltr" className={block ? 'math-block' : 'math'}>{p.value}</code>;
        // KaTeX يهرّب المدخلات، وtrust المعطل يمنع الروابط وHTML داخل المعادلة.
        return <span key={i} dir="ltr" className={block ? 'math-block' : 'math'}
          dangerouslySetInnerHTML={{ __html: katex.renderToString(p.value, { displayMode: block, throwOnError: false, trust: false, strict: 'ignore', maxSize: 20, maxExpand: 200, output: 'htmlAndMathml' }) }} />;
      })}
    </Box>
  );
}
