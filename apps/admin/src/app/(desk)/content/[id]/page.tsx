import Link from 'next/link';
import {notFound} from 'next/navigation';
import {educationalExperienceKinds, findPdfPublication, mediaStorageMode, publicationPdfRevision, publicContent, sourcedKinds} from '@gsp/database';
import {EditorialBody, EditorialImage, editorialPresentation} from '@gsp/ui';
import {ContentEditor} from '@/components/content-editor';
import {VisibilityControl} from '@/components/visibility-control';
import {contentTypes, storedDetails, type EditorValues} from '@/lib/content-fields';
import {editorOptions} from '@/lib/editor-options';
import {database} from '@/lib/database';
import {changeHomepageFeature, changeStatus, removeDraft, saveItem} from '@/lib/editorial-actions';
import {canEditContent, deletableDraft, publicationHistory, scope, statusLabel, visibilityAction, workflow} from '@/lib/editorial';
import {reviewRequirements, uuidPattern} from '@/lib/editorial-input';
import {requireUser} from '@/lib/session';
import {publishArticleExperience} from '@/lib/article-experience';
import {saveRelatedArticles} from '@/lib/article-relations';

const format = new Intl.DateTimeFormat('en-IN', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'});
const publicSections = {
  JOB: 'jobs', EXAM: 'exams', RESULT: 'results', SCHEME: 'schemes', EMPLOYEE: 'employees',
  ARTICLE: 'articles', STUDY: 'study', GK: 'gk', CURRENT_AFFAIRS: 'current-affairs'
} as const;

function publicOrigin() {
  const value = process.env.PUBLIC_SITE_ORIGIN ?? (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : '');
  if (!URL.canParse(value)) return undefined;
  const url = new URL(value);
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.origin : undefined;
}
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
  searchParams: Promise<{error?: string; saved?: string; visibility?: string; edit?: string; attachment?: string; pdf?: string; experience?: string}>;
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
        document: {select: {media: {select: {mimeType: true, sizeBytes: true}}}},
        categories: {include: {translations: {orderBy: {locale: 'desc'}}}},
        tags: {include: {translations: {orderBy: {locale: 'desc'}}}},
        revisions: {orderBy: {version: 'desc'}, take: 20, include: {actor: {select: {email: true}}}}
      }
    }),
    user.role === 'AUTHOR' ? null : db.homepageFeature.findUnique({where: {id: 1}, select: {contentId: true}})
  ]);
  if (!record) notFound();
  const {saved, error, visibility, edit, attachment, pdf} = await searchParams;
  const allowEdit = canEditContent(record.status, user.role);
  const editable = allowEdit && (record.status === 'DRAFT' || edit === '1');
  const scheduled = record.status === 'PUBLISHED' && record.publishedAt && record.publishedAt > new Date();
  const profile = contentTypes[record.kind];
  const action = visibilityAction(record, user.role);
  const steps = workflow(record.status, user.role).filter((step) => step !== 'archive' || action !== 'deactivate');
  const missing = steps.some((step) => ['submit', 'publish', 'schedule'].includes(step))
    ? reviewRequirements(record, sourcedKinds.includes(record.kind)) : [];
  const [options, previouslyPublished] = await Promise.all([
    editable ? editorOptions(record) : null,
    deletableDraft(record) ? db.editorialRevision.count({
      where: {contentId: id, ...publicationHistory}
    }) : null
  ]);
  const title = record.translations.find((item) => item.locale === 'gu') ?? record.translations[0];
  const website = record.status === 'PUBLISHED' && record.publishedAt && !scheduled &&
    (!sourcedKinds.includes(record.kind) || record.sources.some(({url, verifiedAt}) => url.startsWith('https://') && verifiedAt <= new Date()))
    ? publicOrigin() : undefined;
  const featured = home?.contentId === id;
  const publishedTranslations = record.status === 'PUBLISHED' && !scheduled && user.role !== 'AUTHOR'
    ? await Promise.all(record.translations.map(({locale}) => findPdfPublication(db, locale, {contentId: id}))) : [];
  const [related, availableRelated] = publishedTranslations.some(Boolean) ? await Promise.all([
    db.articleRelation.findMany({where: {sourceId: id}, orderBy: {position: 'asc'}}),
    db.content.findMany({where: {id: {not: id}, ...publicContent(new Date())}, orderBy: {publishedAt: 'desc'}, take: 150,
      select: {id: true, translations: {select: {title: true, locale: true}}}})
  ]) : [[], []];
  const canFeature = Boolean(home && record.status === 'PUBLISHED' && record.publishedAt && !scheduled);

  const shared = storedDetails(record.translations[0]?.details).shared;
  const {sourceTitles} = editorialPresentation(record.translations[0]?.details);
  const values: EditorValues = {
    version: String(record.editorVersion),
    vacancies: String(record.recruitment?.vacancies ?? ''),
    'opens-at': inputTime(record.recruitment?.opensAt),
    deadline: inputTime(record.recruitment?.deadline),
    'notification-url': record.recruitment?.notificationUrl ?? '',
    'application-url': record.recruitment?.applicationUrl ?? '',
    'exam-at': inputTime(record.exam?.examAt)
  };
  if (scheduled) values['publication-time'] = inputTime(record.publishedAt);
  if (options) {
    for (const key of ['categories', 'tags'] as const) {
      values[key] = record[key].map(({translations}) =>
        (translations.find(({locale}) => locale === 'en') ?? translations[0])?.slug
      ).filter(Boolean).join(',');
    }
    record.sources.slice(0, 10).forEach(({url, verifiedAt}, index) => {
      values[`source-${index}-url`] = url;
      values[`source-${index}-date`] = verifiedAt.toISOString().slice(0, 10);
      const sourceTitle = sourceTitles[url];
      if (typeof sourceTitle === 'string') values[`source-${index}-title`] = sourceTitle;
    });
    for (const [key, value] of Object.entries(shared)) values[`detail-${key}`] = value;
    for (const item of record.translations) {
      const localized = storedDetails(item.details).localized;
      const presentation = editorialPresentation(item.details);
      const fields = {title: item.title, slug: item.slug, summary: item.summary, body: item.paragraphs.join('\n\n'),
        'body-format': presentation.markdown ? 'Markdown' : 'Plain text',
        'cover-url': presentation.image ?? '', 'cover-alt': presentation.alt, 'cover-caption': presentation.caption,
        'cover-fit': presentation.imageFit, byline: presentation.byline,
        'seo-title': item.seoTitle ?? '', 'seo-description': item.seoDescription ?? ''};
      for (const [key, value] of Object.entries(fields)) values[`${item.locale}-${key}`] = value;
      for (const [key, value] of Object.entries(localized)) values[`${item.locale}-detail-${key}`] = value;
    }
  }

  return (
    <>
      <nav aria-label="Breadcrumb"><Link href="/">Content</Link> / <Link href={`/?kind=${record.kind}`}>{profile.label}</Link></nav>
      <div className="heading">
        <h1 lang={title?.locale}>{title?.title ?? 'Untitled draft'}</h1>
        <span className="badge">{statusLabel(record)}</span>
        {allowEdit && !editable && <Link href={`/content/${id}?edit=1#editor`} className="button-link">{scheduled ? 'Edit scheduled content' : 'Edit published content'}</Link>}
        {previouslyPublished === 0 && <Link href="#delete-draft">Delete draft</Link>}
      </div>
      {record.publishedAt && <p className="muted">Publication time {format.format(record.publishedAt)} UTC</p>}
      {saved === '1' && <p role="status" className="notice">Changes saved.</p>}
      {(visibility === 'active' || visibility === 'inactive') &&
        <p role="status" className="notice">{visibility === 'active' ? 'Content is now visible on the website.' : 'Content is now hidden from the website.'}</p>}
      {typeof error === 'string' && <p role="alert" className="notice error">{error.slice(0, 350)}</p>}
      {action && <section className="section">
        <h2>Website visibility</h2>
        <p>{action === 'activate' ? 'Activate to restore this item at its existing website address.' : 'Deactivate to remove this item from the website. You can activate it again later.'}</p>
        <VisibilityControl id={id} version={record.editorVersion} action={action} destination={`/content/${id}`}/>
      </section>}
      {options && <section id="editor">
        {record.status === 'PUBLISHED' && <p className="notice">{scheduled
          ? 'You can update the content and the scheduled UTC publication time.'
          : 'Saving changes updates the public page immediately. The existing publication date and URLs are kept.'}</p>}
        <ContentEditor key={record.editorVersion} action={saveItem.bind(null, id)} kind={record.kind}
          imageUploadUrl={mediaStorageMode() ? `/content/${id}/inline-image` : undefined}
          initialValues={values} options={options} published={record.status === 'PUBLISHED'} scheduled={Boolean(scheduled)}/>
      </section>}
      {missing.length > 0 && <section className="section">
        <h2>Required before publication</h2>
        <p className="muted">{editable ? 'Add these details and save the draft before submitting it for review.' : 'Return this item to draft to fill in these details.'}</p>
        <ul>{missing.map((entry) => <li key={entry}>{entry}</li>)}</ul>
      </section>}
      {(allowEdit || record.document) && <section id="attachments" className="section">
        <h2>Attachment</h2>
        {attachment === 'saved' && <p role="status">Attachment saved.</p>}
        {attachment && attachment !== 'saved' && <p role="alert" className="notice error">
          {attachment === 'size' ? 'Choose a file up to 8 MB.' :
            attachment === 'invalid' ? 'Choose a valid PDF, JPEG, PNG or WebP file.' :
            attachment === 'exists' ? 'This item already has an attachment.' :
            attachment === 'changed' ? 'The item changed before the attachment could be saved. Reload and try again.' :
            'File storage is unavailable.'}
        </p>}
        {record.document ? <p><a href={`/content/${id}/attachment`}>Open saved attachment</a>{' '}
          <span className="muted">({record.document.media.mimeType}, {Math.ceil(record.document.media.sizeBytes / 1024)} KB)</span></p> :
          mediaStorageMode() && allowEdit ? <form method="post" action={`/content/${id}/attachment`} encType="multipart/form-data" className="inline-form">
            <input type="hidden" name="version" value={record.editorVersion}/>
            <label>PDF or photo, up to 8 MB<input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" required/></label>
            <button type="submit">Upload attachment</button>
          </form> : <p className="muted">File storage is unavailable.</p>}
      </section>}
      {educationalExperienceKinds.includes(record.kind) && user.role !== 'AUTHOR' && <section className="section" id="article-experience">
        <h2>Article experience</h2>
        <p>{record.experienceVersion === 2 ? 'Version 2 ? Educational article' : 'Version 1 ? Original article'}</p>
        {record.experienceVersion === 1 && <Link href={'?experience=preview#article-experience'}>Preview Version 2</Link>}
        {record.experienceVersion === 1 && (await searchParams).experience === 'preview' && <>
          <div className="translation-grid">{record.translations.map(item => <article key={item.locale} className="preview" lang={item.locale}>
            <h3>{item.title}</h3><p>{item.summary}</p>
            <EditorialBody paragraphs={item.paragraphs} markdown={editorialPresentation(item.details).markdown}
              tocLabel={item.locale === 'gu' ? '? ??????' : 'In this article'}/>
          </article>)}</div>
          <p>Version 2 adds article tools, related reading and any quizzes explicitly linked to the article.</p>
          <form action={publishArticleExperience}>
            <input type="hidden" name="id" value={record.id}/>
            <input type="hidden" name="version" value={record.editorVersion}/>
            <button>Apply Version 2</button>
          </form>
        </>}
      </section>}
      {record.experienceVersion === 2 && publishedTranslations.some(Boolean) && <section id="article-pdf" className="section">
        <h2>Article PDF</h2>
        <p>Print the published page and save it to your device. Upload a PDF for the same language and revision.</p>
        {pdf === 'saved' && <p role="status" className="notice">PDF settings saved.</p>}
        {pdf && pdf !== 'saved' && <p role="alert" className="notice error">{pdf === 'changed'
          ? 'The published article changed. Open the current print view and try again.'
          : pdf === 'invalid' ? 'Choose a valid PDF up to 8 MB.' : 'File storage is unavailable.'}</p>}
        <div className="translation-grid">{publishedTranslations.flatMap(item => {
          if (!item) return [];
          const revision = publicationPdfRevision(item);
          const currentPdf = item.articlePdf?.revision === revision;
          const publicUrl = website ? `${website}/${item.locale}/published/${publicSections[record.kind]}/${encodeURIComponent(item.slug)}` : '';
          return <div key={item.locale} className="preview">
            <h3>{item.locale === 'gu' ? 'Gujarati' : 'English'}</h3>
            <p className="badge">{currentPdf ? 'Current PDF' : item.articlePdf ? 'Outdated PDF' : 'Print only'}</p>
            <p><strong>Published revision </strong><code>{revision}</code></p>
            {item.articlePdf && <p>{item.articlePdf.filename} · {Math.ceil(item.articlePdf.media.sizeBytes / 1024)} KB</p>}
            {publicUrl && <p><a href={`${publicUrl}?print=1#article-print`} target="_blank" rel="noopener noreferrer">Print / Save as PDF</a>
              {currentPdf && <> · <a href={`${website}/api/articles/${item.locale}/${record.kind}/${encodeURIComponent(item.slug)}/pdf`}
                target="_blank" rel="noopener noreferrer">Open current PDF</a></>}</p>}
            {mediaStorageMode() && <form method="post" action={`/content/${id}/article-pdf`} encType="multipart/form-data" className="stack">
              <input type="hidden" name="locale" value={item.locale}/><input type="hidden" name="revision" value={revision}/>
              <label>PDF for this revision<input type="file" name="file" accept="application/pdf" required/></label>
              <button type="submit">{item.articlePdf ? 'Replace PDF' : 'Upload PDF'}</button>
              {item.articlePdf && <button className="secondary" type="submit" name="action" value="remove" formNoValidate>Remove PDF</button>}
            </form>}
          </div>;
        })}</div>
      </section>}
      {record.experienceVersion === 2 && publishedTranslations.some(Boolean) && <section id="related-reading" className="section">
        <h2>Related reading</h2>
        <p>Choose up to three published entries. Readers only see entries available in their language.</p>
        <form action={saveRelatedArticles.bind(null, id)} className="stack">
          <input type="hidden" name="version" value={record.editorVersion}/>
          {['first', 'second', 'third'].map((position, index) => <label key={position}>Related entry {index + 1}
            <select name={position} defaultValue={related[index]?.targetId ?? ''}>
              <option value="">Automatic suggestions when no entries are selected</option>
              {related[index] && !availableRelated.some(item => item.id === related[index].targetId) &&
                <option value={related[index].targetId}>Previously selected entry</option>}
              {availableRelated.map(item => <option key={item.id} value={item.id}>{item.translations.find(t => t.locale === 'gu')?.title ??
                item.translations[0]?.title ?? 'Untitled'}</option>)}
            </select></label>)}
          <button>Save related reading</button>
        </form>
      </section>}
      {!!record.translations.length && <section className="section">
        <h2>Private preview</h2>
        {website && <p className="muted">Open the public article to see the website layout.</p>}
        <div className="translation-grid">
          {record.translations.map((item) => <article className="preview" key={item.locale} lang={item.locale}>
            {website && <a href={`${website}/${item.locale}/published/${publicSections[record.kind]}/${encodeURIComponent(item.slug)}`}
              target="_blank" rel="noopener noreferrer">{item.locale === 'gu' ? 'વેબસાઇટ પર ખોલો' : 'Open on website'}</a>}
            {website && <p><a href={`${website}/${item.locale}/published/${publicSections[record.kind]}/${encodeURIComponent(item.slug)}?print=1#article-print`}
              target="_blank" rel="noopener noreferrer">{item.locale === 'gu' ? 'પ્રિન્ટ / PDF સાચવો' : 'Print / Save as PDF'}</a></p>}
            <h3>{item.title}</h3><p className="muted">{item.summary}</p>
            {profile.localized.some(({id}) => storedDetails(item.details).localized[id]) && <dl className="editor-facts">
              {profile.localized.map((spec) => {
                const value = storedDetails(item.details).localized[spec.id];
                return value ? <div key={spec.id}><dt>{spec.label}</dt><dd>{value}</dd></div> : null;
              })}
            </dl>}
            {(() => {
              const presentation = editorialPresentation(item.details);
              return <>
                {presentation.image && <EditorialImage src={presentation.image} alt={presentation.alt} caption={presentation.caption}/>}
                <EditorialBody paragraphs={item.paragraphs} markdown={presentation.markdown} tocLabel="In this article"/>
              </>;
            })()}
          </article>)}
        </div>
      </section>}
      {(Object.keys(shared).length > 0 || record.sources.length > 0 || record.recruitment || record.exam ||
        record.categories.length > 0 || record.tags.length > 0) && <section className="section">
        <h2>Saved details</h2>
        <dl className="editor-facts">
          {profile.shared.map(({id, label}) => shared[id] ? <div key={id}><dt>{label}</dt><dd>{shared[id]}</dd></div> : null)}
          {record.recruitment?.vacancies != null && <div><dt>Vacancies</dt><dd>{record.recruitment.vacancies}</dd></div>}
          {record.recruitment?.opensAt && <div><dt>Applications open</dt><dd>{format.format(record.recruitment.opensAt)} UTC</dd></div>}
          {record.recruitment?.deadline && <div><dt>Application deadline</dt><dd>{format.format(record.recruitment.deadline)} UTC</dd></div>}
          {record.recruitment?.notificationUrl && <div><dt>Official notification</dt><dd>{record.recruitment.notificationUrl}</dd></div>}
          {record.recruitment?.applicationUrl && <div><dt>Official application</dt><dd>{record.recruitment.applicationUrl}</dd></div>}
          {record.exam?.examAt && <div><dt>Exam time</dt><dd>{format.format(record.exam.examAt)} UTC</dd></div>}
          {record.categories.length > 0 && <div><dt>Categories</dt><dd>{record.categories.map(({translations}) => translations[0]?.name).filter(Boolean).join(', ')}</dd></div>}
          {record.tags.length > 0 && <div><dt>Tags</dt><dd>{record.tags.map(({translations}) => translations[0]?.name).filter(Boolean).join(', ')}</dd></div>}
          {record.sources.map(({url, verifiedAt}) => <div key={url}><dt>Official reference</dt><dd>{url} · verified {verifiedAt.toISOString().slice(0, 10)}</dd></div>)}
        </dl>
      </section>}
      {!!steps.length && <section className="section">
        <h2>Workflow</h2>
        <form action={changeStatus.bind(null, id)} className="inline-form">
          <input type="hidden" name="version" value={record.editorVersion}/>
          {steps.filter((step) => step !== 'schedule').map((step) =>
            <button type="submit" name="action" value={step} className={step === 'publish' || step === 'submit' ? undefined : 'secondary'} key={step}
              disabled={missing.length > 0 && (step === 'publish' || step === 'submit')}>{actions[step]}</button>)}
        </form>
        {steps.some((step) => step === 'schedule') && <form action={changeStatus.bind(null, id)} className="inline-form schedule">
          <input type="hidden" name="version" value={record.editorVersion}/>
          <input type="hidden" name="action" value="schedule"/>
          <label>Publication time (UTC)<input name="schedule-at" type="datetime-local" required/></label>
          <button type="submit" disabled={missing.length > 0}>{actions.schedule}</button>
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
      {previouslyPublished === 0 && <section className="section" id="delete-draft">
        <h2>Delete draft</h2>
        <form action={removeDraft.bind(null, id)} className="stack">
          <input type="hidden" name="version" value={record.editorVersion}/>
          <label className="editor-option"><input type="checkbox" name="confirm-delete" value="yes" required/>
            Permanently delete this unpublished draft and its revision history
          </label>
          <button type="submit" className="secondary">Delete draft</button>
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
