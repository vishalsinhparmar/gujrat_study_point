import Link from 'next/link';
import {ContentStatus, publicContent, quizUuid, type Prisma, type QuestionContent, type QuizDraft} from '@gsp/database';
import {database} from '@/lib/database';
import {requireUser} from '@/lib/session';
import {changeQuestion, changeQuiz, deleteQuestionDraft, importQuestions, saveQuestion, saveQuiz, saveQuizTaxonomy, setDailyQuiz} from '@/lib/quiz-actions';
import {QuizQuestionPicker} from '@/components/quiz-question-picker';

const pageSize = 20;
const bankStatuses = [ContentStatus.DRAFT, ContentStatus.IN_REVIEW, ContentStatus.PUBLISHED, ContentStatus.ARCHIVED] as const;
const statusLabels = {DRAFT: 'Draft', IN_REVIEW: 'In review', PUBLISHED: 'Published', ARCHIVED: 'Archived'} as const;

function DeskIcon({name}: {name: 'add' | 'edit' | 'search' | 'delete' | 'archive'}) {
  const paths = {
    add: 'M12 5v14M5 12h14',
    edit: 'm14 6 4 4M5 19l4-1L20 7l-4-4L5 14l-1 5Z',
    search: 'M15 15l5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
    delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5',
    archive: 'M4 8h16v12H4zM3 4h18v4H3zM10 12h4'
  };
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

type Choice = {id: string; label: string};
const editorLanguages = [['gu', 'Gujarati'], ['en', 'English']] as const;
const emptyQuestion = {prompt: '', options: ['', '', '', ''], explanation: ''};

function Choices({label, name, options, selected, required, emptyLabel = 'Select…'}: {
  label: string; name: string; options: Choice[]; selected?: string; required?: boolean; emptyLabel?: string;
}) {
  return <label>{label}<select name={name} defaultValue={selected ?? ''} required={required}>
    <option value="">{emptyLabel}</option>
    {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
  </select></label>;
}

function Workflow({id, version, status, editor, question}: {
  id: string; version: number; status: string; editor: boolean; question?: boolean;
}) {
  if (status !== 'DRAFT' && !editor) return null;
  return <form action={question ? changeQuestion : changeQuiz} className="stack editorial-workflow">
    <input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={version}/>
    <p>Workflow status <strong>{status.replace('_', ' ').toLowerCase()}</strong></p>
    {status === 'DRAFT' && <button name="action" value="review">Submit for review</button>}
    {editor && status === 'IN_REVIEW' && <>
      {question ? <label><input type="checkbox" name="verified"/> I verified both translations, the correct answer and the official reference.</label>
        : <label>Publication time (UTC)<input type="datetime-local" name="publishedAt"/></label>}
      <button name="action" value="publish">Publish{question ? '' : ' or schedule'}</button>
    </>}
    {editor && (status === 'IN_REVIEW' || status === 'ARCHIVED') && <button className="secondary" name="action" value="return">Return to draft</button>}
    {editor && status !== 'ARCHIVED' && <button className="secondary" name="action" value="archive">Archive</button>}
  </form>;
}

export default async function QuizDesk({searchParams}: {searchParams: Promise<{question?: string; quiz?: string; taxonomy?: string; status?: string; error?: string; q?: string; imported?: string; skipped?: string; importError?: string; section?: string; create?: string; topic?: string; questionStatus?: string; page?: string; import?: string}>}) {
  const user = await requireUser();
  const editor = user.role !== 'AUTHOR';
  const scope = editor ? {} : {authorId: user.id};
  const query = await searchParams;
  const db = database();
  const section = query.section === 'classifications' || query.taxonomy || query.status === 'taxonomy' ? 'classifications' :
    query.section === 'builder' || query.quiz ? 'builder' :
      editor && (query.section === 'daily' || query.status === 'daily') ? 'daily' : 'questions';
  const showQuestionEditor = section === 'questions' && (Boolean(query.question) || query.create === 'question');
  const showBank = section === 'questions' && !showQuestionEditor;
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 120) : '';
  const topicId = typeof query.topic === 'string' && quizUuid.test(query.topic) ? query.topic : undefined;
  const questionStatus = bankStatuses.find(status => status === query.questionStatus);
  const questionFilter: Prisma.QuizQuestionWhereInput = {
    ...scope, ...(topicId && {topicId}), ...(questionStatus && {status: questionStatus}),
    ...(search && {OR: [
      {content: {path: ['en', 'prompt'], string_contains: search, mode: 'insensitive'}},
      {content: {path: ['gu', 'prompt'], string_contains: search}}
    ]})
  };
  const total = showBank ? await db.quizQuestion.count({where: questionFilter}) : 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const requestedPage = typeof query.page === 'string' && /^\d{1,9}$/.test(query.page) ? Number(query.page) : 1;
  const page = Math.max(1, Math.min(requestedPage, totalPages));
  const bankHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set('q', search);
    if (topicId) params.set('topic', topicId);
    if (questionStatus) params.set('questionStatus', questionStatus);
    if (targetPage > 1) params.set('page', String(targetPage));
    return `/quizzes${params.size ? `?${params}` : ''}#question-bank`;
  };
  const [taxonomy, questions, bank, quizzes, articleRows, question, quiz, daily] = await Promise.all([
    db.quizTaxonomy.findMany({orderBy: [{kind: 'asc'}, {en: 'asc'}]}),
    showBank ? db.quizQuestion.findMany({where: questionFilter, include: {topic: {select: {en: true}}, _count: {select: {revisions: true}}},
      orderBy: [{updatedAt: 'desc'}, {id: 'asc'}], skip: (page - 1) * pageSize, take: pageSize}) : [],
    section === 'builder' ? db.quizQuestion.findMany({where: {status: 'PUBLISHED'}, orderBy: {updatedAt: 'desc'}, take: 500}) : [],
    section === 'builder' || section === 'daily' ? db.quiz.findMany({where: scope, orderBy: {updatedAt: 'desc'}, take: 100}) : [],
    showBank || section === 'builder' ? db.content.findMany({where: publicContent(new Date()), orderBy: {publishedAt: 'desc'}, take: 150,
      select: {id: true, experienceVersion: true, translations: {select: {locale: true, title: true}}}}) : [],
    query.question && quizUuid.test(query.question)
      ? db.quizQuestion.findFirst({where: {id: query.question, ...scope}}) : null,
    query.quiz && quizUuid.test(query.quiz) ? db.quiz.findFirst({where: {id: query.quiz, ...scope}}) : null,
    section === 'daily' ? db.quizDaily.findMany({orderBy: {day: 'desc'}, take: 30, include: {quiz: true}}) : []
  ]);
  const topics = taxonomy.filter(item => item.kind === 'TOPIC').map(item => ({id: item.id, label: `${item.en} · ${item.gu}`}));
  const subjects = taxonomy.filter(item => item.kind === 'SUBJECT').map(item => ({id: item.id, label: item.en}));
  const selectedTaxonomy = taxonomy.find(item => item.id === query.taxonomy);
  const articleOptions = articleRows.map(row => ({id: row.id,
    label: row.translations.find(item => item.locale === 'en')?.title ?? row.translations[0]?.title ?? 'Untitled'}));
  const linkableArticles = articleOptions.filter((_, index) => articleRows[index].experienceVersion === 2);
  const entry = question?.content as QuestionContent | undefined;
  const draft = quiz?.draft as QuizDraft | undefined;
  const canEditQuestion = !question || question.status === 'DRAFT' || (editor && question.status === 'PUBLISHED');
  const canEditQuiz = !quiz || quiz.status === 'DRAFT' || (editor && quiz.status === 'PUBLISHED');
  return <>
    <h1>Quiz desk</h1>
    <nav aria-label="Quiz desk sections" className="quiz-desk-nav">
      <Link href="/quizzes" aria-current={section === 'questions' ? 'page' : undefined}>Question bank</Link>
      <Link href="/quizzes?section=builder" aria-current={section === 'builder' ? 'page' : undefined}>Quiz builder</Link>
      <Link href="/quizzes?section=classifications" aria-current={section === 'classifications' ? 'page' : undefined}>Subjects, topics and exams</Link>
      {editor && <Link href="/quizzes?section=daily" aria-current={section === 'daily' ? 'page' : undefined}>Daily quiz</Link>}
    </nav>
    {query.status && <p className="notice" role="status">{query.status === 'deleted' ? 'Draft question deleted.' : query.status === 'removed' ? 'Question archived.' : query.status === 'imported' ? 'Candidates were saved as drafts. Verify each question before review.' : 'Changes saved.'}</p>}
    {typeof query.error === 'string' && <p className="notice error" role="alert">{query.error.slice(0, 180)}</p>}
    {section === 'classifications' && <section id="quiz-taxonomy" className="section">
      <h2>Subjects, topics and exams</h2>
      {taxonomy.length ? <ul>{taxonomy.map(item => <li key={item.id}>{item.kind.toLowerCase()} · {item.en} · <span lang="gu">{item.gu}</span>
        {editor && <> · <Link className="button-link quiz-secondary" href={`/quizzes?taxonomy=${item.id}#quiz-taxonomy`}><DeskIcon name="edit"/> Edit</Link></>}</li>)}</ul> : <p>Create a subject and at least one topic to start the bank.</p>}
      {editor && <form action={saveQuizTaxonomy} className="quiz-desk-fields">
        <input type="hidden" name="id" value={selectedTaxonomy?.id ?? ''}/>
        <label>Type<select name="kind" defaultValue={selectedTaxonomy?.kind ?? 'SUBJECT'}>
          <option value="SUBJECT">Subject</option><option value="TOPIC">Topic</option><option value="EXAM">Exam</option>
        </select></label>
        <Choices options={subjects} name="parentId" label="Parent subject (topics only)" selected={selectedTaxonomy?.parentId ?? undefined}/>
        <label>Gujarati label<input name="gu" lang="gu" defaultValue={selectedTaxonomy?.gu} required maxLength={160}/></label>
        <label>English label<input name="en" defaultValue={selectedTaxonomy?.en} required maxLength={160}/></label>
        <label>URL slug<input name="slug" defaultValue={selectedTaxonomy?.slug} readOnly={!!selectedTaxonomy}
          required maxLength={120} placeholder="gpsc" pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label>
        <button>Save classification</button>
      </form>}
    </section>}
    {showBank && <section id="question-bank" className="section">
      <div className="quiz-desk-heading">
        <h2>Question bank</h2>
        <div className="quiz-desk-actions">
          <Link className="button-link" href="/quizzes?create=question#question-editor"><DeskIcon name="add"/> Add question</Link>
          <Link className="button-link quiz-secondary" href="/quizzes?import=1#question-import">Import questions</Link>
        </div>
      </div>
      {typeof query.importError === 'string' && <p className="notice error" role="alert">{query.importError.slice(0, 180)}</p>}
      {typeof query.imported === 'string' && /^\d{1,2}$/.test(query.imported) &&
        <p className="notice" role="status">{query.imported} drafts imported. {/^\d{1,2}$/.test(query.skipped ?? '') ? query.skipped : '0'} duplicates skipped.</p>}
      <form method="get" action="/quizzes#question-bank" className="quiz-bank-filters">
        <label>Search questions<input name="q" type="search" placeholder="Gujarati or English" defaultValue={search} maxLength={120}/></label>
        <Choices label="Topic" name="topic" options={topics} selected={topicId} emptyLabel="All topics"/>
        <label>Status<select name="questionStatus" defaultValue={questionStatus ?? ''}>
          <option value="">All statuses</option>
          {bankStatuses.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
        </select></label>
        <button><DeskIcon name="search"/> Search</button>
        {(search || topicId || questionStatus) && <Link className="button-link quiz-secondary" href="/quizzes#question-bank">{search ? 'Clear search' : 'Clear filters'}</Link>}
      </form>
      <p className="meta" role="status">{search ? `${total} ${total === 1 ? 'match' : 'matches'} for ?${search}?` : `${total} ${total === 1 ? 'question' : 'questions'}`}</p>
      {!questions.length && <p className="preview">{search || topicId || questionStatus ? 'No questions match these filters.' : 'No questions yet. Add a question or import a set.'}</p>}
      <ul className="quiz-bank-list">{questions.map(item => {
        const content = item.content as QuestionContent;
        const deletable = item.status === 'DRAFT' && !item._count.revisions;
        return <li key={item.id}>
          <div>
            <strong lang={content.gu.prompt ? 'gu' : 'en'}>{content.gu.prompt || content.en.prompt || 'Imported draft'}</strong>
            {content.gu.prompt && content.en.prompt && <div className="meta" lang="en">{content.en.prompt}</div>}
            <div className="quiz-bank-meta"><span className="meta">{item.topic.en}</span><span className="quiz-bank-status" data-status={item.status}>{statusLabels[item.status as keyof typeof statusLabels] ?? item.status}</span></div>
          </div>
          <div className="quiz-desk-actions">
            <Link className="button-link quiz-secondary" href={`/quizzes?question=${item.id}#question-editor`}><DeskIcon name="edit"/> {item.status === 'DRAFT' || (editor && item.status === 'PUBLISHED') ? 'Edit' : 'View'}</Link>
            {(deletable || (editor && item.status !== 'ARCHIVED')) && <details className="quiz-bank-confirm">
              <summary className="button-link quiz-secondary"><DeskIcon name={deletable ? 'delete' : 'archive'}/> {deletable ? 'Delete' : 'Archive'}</summary>
              <form action={deletable ? deleteQuestionDraft : changeQuestion}>
                <input type="hidden" name="id" value={item.id}/><input type="hidden" name="version" value={item.version}/>
                <input type="hidden" name="returnToBank" value="1"/>
                <p>{deletable ? 'Permanently delete this unpublished draft?' : 'Archive this question?'}</p>
                <button name="action" value={deletable ? 'delete' : 'archive'}>{deletable ? 'Delete draft' : 'Confirm archive'}</button>
              </form>
            </details>}
          </div>
        </li>;
      })}</ul>
      {totalPages > 1 && <nav className="quiz-desk-actions quiz-bank-pagination" aria-label="Question bank pages">
        {page > 1 && <Link className="button-link quiz-secondary" href={bankHref(page - 1)}>Previous</Link>}
        <span>Page {page} of {totalPages}</span>
        {page < totalPages && <Link className="button-link quiz-secondary" href={bankHref(page + 1)}>Next</Link>}
      </nav>}
      <details id="question-import" open={query.import === '1' || typeof query.importError === 'string'}><summary>Import question candidates from a published article</summary>
        <p>Import numbered questions with A–D options from the published translation, or paste the questions below if they are stored separately. Confirm the answer and complete the translations before review.</p>
        <form action={importQuestions} className="quiz-desk-fields">
          <Choices options={articleOptions} name="articleId" label="Published article" required/>
          <Choices options={topics} name="topicId" label="Topic" required/>
          <label>Source language<select name="locale"><option value="gu">Gujarati</option><option value="en">English</option></select></label>
          <label>MCQ Markdown (optional)<textarea name="mcqMarkdown" rows={6} maxLength={60000}
            placeholder={'1. Question text\nA. First option\nB. Second option\nC. Third option\nD. Fourth option'}/></label>
          <button>Import draft candidates</button>
        </form>
      </details>
    </section>}
    {showQuestionEditor && <section id="question-editor" className="section">
      <Link className="button-link quiz-secondary" href="/quizzes#question-bank">? Question bank</Link>
      <h2>{question ? 'Edit question' : 'New question'}</h2>
      {canEditQuestion && <form action={saveQuestion} className="stack">
        <input type="hidden" name="id" value={question?.id ?? ''}/><input type="hidden" name="version" value={question?.version ?? 0}/>
        <div className="quiz-desk-fields">
          <Choices options={topics} name="topicId" label="Topic" required selected={question?.topicId}/>
          <label>Difficulty<select name="difficulty" defaultValue={entry?.difficulty ?? 'medium'}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
          <label>Correct answer<select required name="correct" defaultValue={entry && entry.correct >= 0 ? entry.correct : ''}>
            <option value="">Verify and choose</option>{['A','B','C','D'].map((letter,index) => <option key={letter} value={index}>{letter}</option>)}
          </select></label>
          <label>Official reference<input type="url" name="source" required defaultValue={entry?.source} maxLength={2000}/></label>
        </div>
        <div className="translation-grid">{editorLanguages.map(([locale, label]) => {
          const text = entry?.[locale] ?? emptyQuestion;
          return <fieldset key={locale} className="stack"><legend>{label}</legend>
            <label>Prompt<textarea name={`${locale}-prompt`} lang={locale} defaultValue={text.prompt} maxLength={1000}/></label>
            {text.options.map((option,index) => <label key={index}>Option {['A','B','C','D'][index]}
              <input name={`${locale}-option-${index}`} lang={locale} defaultValue={option} maxLength={400}/></label>)}
            <label>Explanation<textarea name={`${locale}-explanation`} lang={locale} defaultValue={text.explanation} maxLength={1800}/></label>
          </fieldset>;
        })}</div>
        <button>Save question draft</button>
      </form>}
      {question && !canEditQuestion && entry && <div className="translation-grid">{editorLanguages.map(([locale,label]) =>
        <section className="preview" key={locale} lang={locale}><h3>{label}</h3><p>{entry[locale].prompt}</p>
          <ol type="A">{entry[locale].options.map((option,index) => <li key={index}>{option}{entry.correct === index && <strong> · Correct</strong>}</li>)}</ol>
          <p>{entry[locale].explanation}</p></section>)}</div>}
      {question && <Workflow id={question.id} status={question.status} version={question.version} editor={editor} question/>}
    </section>}
    {section === 'builder' && <section id="quiz-editor" className="section">
      <h2>Quiz builder</h2>
      <ul>{quizzes.map(item => <li key={item.id}><Link href={`/quizzes?quiz=${item.id}#quiz-editor`}>{(item.draft as QuizDraft).en.title}</Link>
        {' · '}{item.status.replace('_', ' ').toLowerCase()}</li>)}</ul>
      <p><Link className="button-link" href="/quizzes?section=builder#quiz-editor"><DeskIcon name="add"/> Add quiz</Link></p>
      {canEditQuiz && <form action={saveQuiz} className="stack">
        <input type="hidden" name="id" value={quiz?.id ?? ''}/><input type="hidden" name="version" value={quiz?.version ?? 0}/>
        <div className="translation-grid">{editorLanguages.map(([locale,label]) => <fieldset key={locale} className="stack">
          <legend>{label}</legend><label>Title<input name={`${locale}-title`} lang={locale} required maxLength={250} defaultValue={draft?.[locale].title}/></label>
          <label>Description<textarea name={`${locale}-description`} lang={locale} maxLength={800} defaultValue={draft?.[locale].description}/></label>
        </fieldset>)}</div>
        <div className="quiz-desk-fields">
          <label>URL slug<input name="slug" required readOnly={!!quiz} defaultValue={quiz?.slug} maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label>
          <label>Timed mode minutes (0 for practice only)<input type="number" name="minutes" min={0} max={180} defaultValue={draft?.minutes ?? 0}/></label>
          <label>Penalty per incorrect answer<input type="number" name="penalty" min={0} max={1} step=".01" defaultValue={(draft?.penalty ?? 0) / 100}/></label>
          <Choices options={linkableArticles} name="articleId" label="Linked Version 2 article" selected={draft?.articleId ?? undefined}/>
        </div>
        <fieldset><legend>Classifications</legend><div className="quiz-desk-options">{taxonomy.map(item =>
          <label key={item.id}><input type="checkbox" name="taxonomyIds" value={item.id} defaultChecked={draft?.taxonomyIds.includes(item.id)}/>
            {item.kind.toLowerCase()} · {item.en}</label>)}</div></fieldset>
        <QuizQuestionPicker key={quiz?.id ?? 'new'} initial={draft?.questionIds ?? []} topics={topics}
          options={bank.map(item => {
            const content = item.content as QuestionContent;
            return {id: item.id, topicId: item.topicId, gu: content.gu.prompt, en: content.en.prompt};
          })}/>
        <button>Save quiz draft</button>
      </form>}
      {quiz && <Workflow id={quiz.id} status={quiz.status} version={quiz.version} editor={editor}/>}
    </section>}
    {section === 'daily' && <section id="daily-quiz" className="section">
      <h2>Daily quiz</h2><p>Selections appear on the calendar date in Gujarat when the quiz is public.</p>
      <form action={setDailyQuiz} className="quiz-desk-fields">
        <label>Calendar date<input name="day" type="date" required/></label>
        <Choices options={quizzes.filter(item => !item.archivedAt).map(item => ({id: item.id, label: (item.draft as QuizDraft).en.title}))}
          name="quizId" label="Quiz"/>
        <button name="action" value="save">Set daily quiz</button><button className="secondary" name="action" value="remove">Clear selection for this date</button>
      </form>
      <ul>{daily.map(item => <li key={item.day.toISOString()}>{item.day.toISOString().slice(0, 10)} · {(item.quiz.draft as QuizDraft).en.title}</li>)}</ul>
    </section>}
  </>;
}
