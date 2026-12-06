import Link from 'next/link';
import {notFound} from 'next/navigation';
import {database} from '@/lib/database';
import {changeHomepageFeature, changeStatus, saveItem} from '@/lib/editorial-actions';
import {scope, workflow} from '@/lib/editorial';
import {locales, uuidPattern} from '@/lib/editorial-input';
import {requireUser} from '@/lib/session';

const format = new Intl.DateTimeFormat('en-IN', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'});
const actions: Record<string, string> = {
  submit: 'Submit for review',
  return: 'Return to draft',
  publish: 'Publish now',
  schedule: 'Schedule publication',
  archive: 'Archive',
  reopen: 'Reopen as draft'
};

function inputTime(date?: Date | null) {
  return date?.toISOString().slice(0, 16) ?? '';
}

export default async function EditItem({params, searchParams}: {
  params: Promise<{id: string}>;
  searchParams: Promise<{error?: string; saved?: string}>;
}) {
  const user = await requireUser();
  const {id} = await params;
  if (!uuidPattern.test(id)) notFound();
  const db = database();
  const [record, home] = await Promise.all([
    db.content.findFirst({
      where: {id, ...scope(user)},
      include: {
        translations: true, sources: {orderBy: {url: 'asc'}}, recruitment: true, exam: true,
        categories: {include: {translations: {orderBy: {locale: 'desc'}}}},
        tags: {include: {translations: {orderBy: {locale: 'desc'}}}},
        revisions: {orderBy: {version: 'desc'}, take: 20, include: {actor: {select: {email: true}}}}
      }
    }),
    user.role === 'AUTHOR' ? null : db.homepageFeature.findUnique({where: {id: 1}, select: {contentId: true}})
  ]);
  if (!record) notFound();
  const {saved, error} = await searchParams;
  const editable = record.status === 'DRAFT';
  const scheduled = record.status === 'PUBLISHED' && record.publishedAt && record.publishedAt > new Date();
  const state = scheduled ? 'scheduled' : record.status.toLowerCase().replace('_', ' ');
  const title = record.translations.find((item) => item.locale === 'gu') ?? record.translations[0];
  const steps = workflow(record.status, user.role);
  const featured = home?.contentId === id;
  const canFeature = Boolean(home && record.status === 'PUBLISHED' && record.publishedAt && !scheduled);

  return (
    <>
      <nav aria-label="Breadcrumb"><Link href="/">Content</Link> / {record.kind.toLowerCase().replaceAll('_', ' ')}</nav>
      <div className="heading">
        <h1 lang={title?.locale}>{title?.title ?? 'Untitled draft'}</h1>
        <span className="badge">{state}</span>
      </div>
      {record.publishedAt && <p className="muted">Publication time {format.format(record.publishedAt)} UTC</p>}
      {saved === '1' && <p role="status" className="notice">Changes saved.</p>}
      {typeof error === 'string' && <p role="alert" className="notice error">{error.slice(0, 350)}</p>}
      <form action={saveItem.bind(null, id)} className="stack">
        <input type="hidden" name="version" value={record.editorVersion}/>
        <div className="translation-grid">
          {locales.map((locale) => {
            const translation = record.translations.find((item) => item.locale === locale);
            return (
              <fieldset key={locale} disabled={!editable}>
                <legend>{locale === 'gu' ? 'Gujarati · ગુજરાતી' : 'English'}</legend>
                <label>Title<input lang={locale} name={`${locale}-title`} maxLength={250} defaultValue={translation?.title}/></label>
                <label>URL slug<input lang={locale} name={`${locale}-slug`} maxLength={160} defaultValue={translation?.slug}/></label>
                <label>Summary<textarea lang={locale} name={`${locale}-summary`} maxLength={1500} rows={3} defaultValue={translation?.summary}/></label>
                <label>Body <span className="muted">Separate paragraphs with a blank line.</span>
                  <textarea lang={locale} name={`${locale}-body`} maxLength={30000} rows={8} defaultValue={translation?.paragraphs.join('\n\n')}/></label>
                <label>SEO title<input lang={locale} name={`${locale}-seo-title`} maxLength={250} defaultValue={translation?.seoTitle ?? ''}/></label>
                <label>SEO description<textarea lang={locale} name={`${locale}-seo-description`} maxLength={500} rows={2} defaultValue={translation?.seoDescription ?? ''}/></label>
              </fieldset>
            );
          })}
        </div>
        <fieldset disabled={!editable}>
          <legend>Categories and tags</legend>
          <p className="muted">Use comma-separated slugs from the <Link href="/taxonomy">taxonomy list</Link>.</p>
          <label>Category slugs<input name="categories" maxLength={2000}
            defaultValue={record.categories.map(({translations}) => translations[0]?.slug).filter(Boolean).join(', ')}/></label>
          <label>Tag slugs<input name="tags" maxLength={2000}
            defaultValue={record.tags.map(({translations}) => translations[0]?.slug).filter(Boolean).join(', ')}/></label>
        </fieldset>
        <fieldset disabled={!editable}>
          <legend>Official references</legend>
          <label htmlFor="sources">Verified sources</label>
          <p className="muted" id="source-hint">Enter one per line as YYYY-MM-DD followed by the HTTPS URL. Use the date you checked the official source.</p>
          <textarea id="sources" name="sources" aria-describedby="source-hint" rows={3} maxLength={10000}
            defaultValue={record.sources.map(({verifiedAt, url}) => `${verifiedAt.toISOString().slice(0, 10)} ${url}`).join('\n')}/>
        </fieldset>
        {record.kind === 'JOB' && <fieldset disabled={!editable}>
          <legend>Recruitment</legend>
          <div className="translation-grid">
            <label>Vacancies<input name="vacancies" type="number" min={1} max={2147483647} defaultValue={record.recruitment?.vacancies ?? ''}/></label>
            <label>Opens (UTC)<input name="opens-at" type="datetime-local" defaultValue={inputTime(record.recruitment?.opensAt)}/></label>
            <label>Deadline (UTC)<input name="deadline" type="datetime-local" defaultValue={inputTime(record.recruitment?.deadline)}/></label>
            <label>Official notification URL<input name="notification-url" type="url" maxLength={2048} defaultValue={record.recruitment?.notificationUrl ?? ''}/></label>
            <label>Official application URL<input name="application-url" type="url" maxLength={2048} defaultValue={record.recruitment?.applicationUrl ?? ''}/></label>
          </div>
        </fieldset>}
        {record.kind === 'EXAM' && <fieldset disabled={!editable}>
          <legend>Exam details</legend>
          <label>Exam time (UTC)<input type="datetime-local" name="exam-at" defaultValue={inputTime(record.exam?.examAt)}/></label>
        </fieldset>}
        {editable && <button type="submit">Save draft</button>}
      </form>
      {!!record.translations.length && <section className="section">
        <h2>Private preview</h2>
        <div className="translation-grid">
          {record.translations.map((item) => <article className="preview" key={item.locale} lang={item.locale}>
            <h3>{item.title}</h3><p className="muted">{item.summary}</p>
            {item.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </article>)}
        </div>
      </section>}
      {!!steps.length && <section className="section">
        <h2>Workflow</h2>
        <form action={changeStatus.bind(null, id)} className="inline-form">
          <input type="hidden" name="version" value={record.editorVersion}/>
          {steps.filter((step) => step !== 'schedule').map((step) =>
            <button type="submit" name="action" value={step} className={step === 'publish' || step === 'submit' ? undefined : 'secondary'} key={step}>{actions[step]}</button>)}
        </form>
        {steps.some((step) => step === 'schedule') && <form action={changeStatus.bind(null, id)} className="inline-form schedule">
          <input type="hidden" name="version" value={record.editorVersion}/>
          <input type="hidden" name="action" value="schedule"/>
          <label>Publication time (UTC)<input name="schedule-at" type="datetime-local" required/></label>
          <button type="submit">{actions.schedule}</button>
        </form>}
      </section>}
      {(featured || canFeature) && <section className="section">
        <h2>Homepage lead</h2>
        <p className="muted">{featured ? 'This item is selected as the homepage lead.' : 'Select this published item as the homepage lead.'}</p>
        <form action={changeHomepageFeature.bind(null, id)} className="inline-form">
          <input type="hidden" name="version" value={record.editorVersion}/>
          <input type="hidden" name="previous" value={home?.contentId ?? ''}/>
          <button type="submit" name="feature-action" value={featured ? 'clear' : 'select'} className="secondary">
            {featured ? 'Remove from homepage lead' : 'Set as homepage lead'}
          </button>
        </form>
      </section>}
      <section className="section">
        <h2>Revision history</h2>
        {record.revisions.length ? record.revisions.map((revision) => <details key={revision.id} className="revision">
          <summary>Version {revision.version} · {revision.action.toLowerCase()} · {revision.actor?.email ?? 'Former account'} · {format.format(revision.createdAt)} UTC</summary>
          <pre>{JSON.stringify(revision.snapshot, null, 2)}</pre>
        </details>) : <p className="muted">This item has no recorded revisions yet.</p>}
      </section>
    </>
  );
}
