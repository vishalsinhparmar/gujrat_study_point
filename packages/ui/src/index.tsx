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
      <path d="M7 14c5-1 9 0 13 3 4-3 8-4 13-3l5 19c-7-1-12-1-18 2-6-3-11-3-18-2Z" fill="#694332" stroke="#432a20" strokeLinejoin="round"/>
      <path d="M8 11c5-2 9-1 12 2 3-3 7-4 12-2l4 19c-6-1-11 0-16 3-5-3-10-4-16-3Z" fill="#be9064" stroke="#694332" strokeLinejoin="round"/>
      <path d="M9 8c5-2 8-1 11 2 3-3 6-4 11-2l3 18c-5-1-10 0-14 4-4-4-9-5-14-4Z" fill="#f3deb3" stroke="#694332" strokeLinejoin="round"/>
      <path d="M20 10v20M10 13q4-1 7 2m-8 3q5-1 8 2m-9 3q5-1 9 2m6-10q3-3 7-2m-7 7q3-3 8-2m-8 7q4-3 9-2" fill="none" stroke="#8b6545" strokeLinecap="round"/>
    </svg>
  );
}
export {EditorialBody, EditorialImage, EditorialOutline, editorialPresentation, editorialUrl, inlineImagePath, readingMinutes} from './editorial-content';
