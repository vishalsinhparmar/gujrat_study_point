import type {HTMLAttributes, ReactNode} from 'react';

export function Container({className = '', ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div className={`container ${className}`} {...props} />;
}

export function SectionHeading({eyebrow, title, action}: {eyebrow?: string; title: string; action?: ReactNode}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function StatusBadge({children, tone = 'open'}: {children: ReactNode; tone?: 'open' | 'neutral'}) {
  return <span className={`status-badge status-${tone}`}>{children}</span>;
}

export function BrandMark({className = ''}: {className?: string}) {
  return (
    <svg className={className} viewBox="0 0 40 40" role="img" aria-label="Open book">
      <path d="M5.5 9.5c5.5 0 10 1.5 14.5 5v17c-4.5-3.5-9-5-14.5-5v-17Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
      <path d="M34.5 9.5c-5.5 0-10 1.5-14.5 5v17c4.5-3.5 9-5 14.5-5v-17Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
    </svg>
  );
}
