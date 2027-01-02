import type { ReactNode } from 'react';

/** ترويسة صفحات G3: فتات الخبز كما في التصميم (عنصران دون «مساحة الطالب»)، والعنوان والفرعي، وأدوات الصفحة في الطرف المقابل. */
export default function G3Head({ title, sub, crumb, children }: { title: string; sub?: string; crumb: string[]; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <p className="crumbs">{crumb.join(' / ')}</p>
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {children && <div className="tools">{children}</div>}
    </header>
  );
}
