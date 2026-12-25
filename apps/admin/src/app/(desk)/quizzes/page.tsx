import Link from 'next/link';
import {publicContent, quizUuid, type QuestionContent, type QuizDraft} from '@gsp/database';
import {database} from '@/lib/database';
import {requireUser} from '@/lib/session';
import {changeQuestion, changeQuiz, importQuestions, saveQuestion, saveQuiz, saveQuizTaxonomy, setDailyQuiz} from '@/lib/quiz-actions';
import {QuizQuestionPicker} from '@/components/quiz-question-picker';

type Choice = {id: string; label: string};
const editorLanguages = [['gu', 'Gujarati'], ['en', 'English']] as const;
const emptyQuestion = {prompt: '', options: ['', '', '', ''], explanation: ''};

function Choices({label, name, options, selected, required}: {
  label: string; name: string; options: Choice[]; selected?: string; required?: boolean;
}) {
  return <label>{label}<select name={name} defaultValue={selected ?? ''} required={required}>
    <option value="">Select…</option>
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

export default async function QuizDesk({searchParams}: {searchParams: Promise<{question?: string; quiz?: string; taxonomy?: string; status?: string; error?: string; q?: string; imported?: string; skipped?: string; importError?: string}>}) {
  const user = await requireUser();
  const editor = user.role !== 'AUTHOR';
  const scope = editor ? {} : {authorId: user.id};
  const query = await searchParams;
  const db = database();
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 120) : '';
  const [taxonomy, questions, bank, quizzes, articleRows, question, quiz, daily] = await Promise.all([
    db.quizTaxonomy.findMany({orderBy: [{kind: 'asc'}, {en: 'asc'}]}),
    db.quizQuestion.findMany({where: {...scope, ...(search ? {OR: [
      {content: {path: ['en', 'prompt'], string_contains: search, mode: 'insensitive'}},
      {content: {path: ['gu', 'prompt'], string_contains: search}}
    ]} : {})}, orderBy: {updatedAt: 'desc'}, take: 60}),
    db.quizQuestion.findMany({where: {status: 'PUBLISHED'}, orderBy: {updatedAt: 'desc'}, take: 500}),
    db.quiz.findMany({where: scope, orderBy: {updatedAt: 'desc'}, take: 100}),
    db.content.findMany({where: publicContent(new Date()), orderBy: {publishedAt: 'desc'}, take: 150,
      select: {id: true, experienceVersion: true, translations: {select: {locale: true, title: true}}}}),
    query.question && quizUuid.test(query.question)
      ? db.quizQuestion.findFirst({where: {id: query.question, ...scope}}) : null,
    query.quiz && quizUuid.test(query.quiz) ? db.quiz.findFirst({where: {id: query.quiz, ...scope}}) : null,
    editor ? db.quizDaily.findMany({orderBy: {day: 'desc'}, take: 30, include: {quiz: true}}) : []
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
      <a href="#quiz-taxonomy">Subjects, topics and exams</a><a href="#question-bank">Question bank</a>
      <a href="#quiz-editor">Quiz builder</a>{editor && <a href="#daily-quiz">Daily quiz</a>}
    </nav>
    {query.status && <p className="notice" role="status">{query.status === 'imported' ? 'Candidates were saved as drafts. Verify each question before review.' : 'Changes saved.'}</p>}
    {typeof query.error === 'string' && <p className="notice error" role="alert">{query.error.slice(0, 180)}</p>}
    <section id="quiz-taxonomy" className="section">
      <h2>Subjects, topics and exams</h2>
      {taxonomy.length ? <ul>{taxonomy.map(item => <li key={item.id}>{item.kind.toLowerCase()} · {item.en} · <span lang="gu">{item.gu}</span>
        {editor && <> · <Link href={`/quizzes?taxonomy=${item.id}#quiz-taxonomy`}>Edit</Link></>}</li>)}</ul> : <p>Create a subject and at least one topic to start the bank.</p>}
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
    </section>
    <section id="question-bank" className="section">
      <h2>Question bank</h2>
      {typeof query.importError === 'string' && <p className="notice error" role="alert">{query.importError.slice(0, 180)}</p>}
      {typeof query.imported === 'string' && /^\d{1,2}$/.test(query.imported) &&
        <p className="notice" role="status">{query.imported} drafts imported. {/^\d{1,2}$/.test(query.skipped ?? '') ? query.skipped : '0'} duplicates skipped.</p>}
      <form method="get" action="/quizzes#question-bank" className="inline-form"><label>Search questions<input name="q" defaultValue={search}/></label><button>Search</button></form>
      {search && <p role="status">{questions.length === 60 ? '60 most recent matches' : `${questions.length} ${questions.length === 1 ? 'match' : 'matches'}`} for “{search}”. <Link href="/quizzes#question-bank">Clear search</Link></p>}
      {!questions.length && <p>{search ? 'Try part of a question in Gujarati or English.' : 'No questions are visible in your bank yet.'}</p>}
      <ul>{questions.map(item => {
        const content = item.content as QuestionContent;
        return <li key={item.id}><Link href={`/quizzes?question=${item.id}#question-editor`}>{content.en.prompt || content.gu.prompt || 'Imported draft'}</Link>
          {' · '}{item.status.replace('_', ' ').toLowerCase()}</li>;
      })}</ul>
      <p><Link href="/quizzes#question-editor">New question</Link></p>
      <details open={typeof query.importError === 'string'}><summary>Import question candidates from a published article</summary>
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
    </section>
    <section id="question-editor" className="section">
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
    </section>
    <section id="quiz-editor" className="section">
      <h2>Quiz builder</h2>
      <ul>{quizzes.map(item => <li key={item.id}><Link href={`/quizzes?quiz=${item.id}#quiz-editor`}>{(item.draft as QuizDraft).en.title}</Link>
        {' · '}{item.status.replace('_', ' ').toLowerCase()}</li>)}</ul>
      <p><Link href="/quizzes#quiz-editor">New quiz</Link></p>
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
        <QuizQuestionPicker key={quiz?.id ?? 'new'} initial={draft?.questionIds ?? []}
          options={bank.map(item => ({id: item.id, label: (item.content as QuestionContent).en.prompt}))}/>
        <button>Save quiz draft</button>
      </form>}
      {quiz && <Workflow id={quiz.id} status={quiz.status} version={quiz.version} editor={editor}/>}
    </section>
    {editor && <section id="daily-quiz" className="section">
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
