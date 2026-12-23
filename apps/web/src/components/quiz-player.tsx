'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import type {QuizSummary} from '@/content/quiz-api';

type Question = {id: string; prompt: string; options: string[]};
type Review = Question & {correct: number; selected: number | null; explanation: string; source: string};
type Attempt = {
  id: string; mode: 'PRACTICE' | 'TIMED'; version: number; deadline: string | null; serverTime: string;
  selections: Record<string, number>; questions?: Question[]; feedback?: Review;
  result?: {correct: number; incorrect: number; unanswered: number; score: number; total: number; review: Review[]};
};

const failure = (response: Response) => new Error(response.status === 409 ? 'conflict' : String(response.status));

async function attemptRequest(url: string, method = 'GET', data?: object) {
  const result = await fetch(url, {method, cache: 'no-store', signal: AbortSignal.timeout(10_000),
    ...(data ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)} : {})});
  if (!result.ok) throw failure(result);
  return await result.json() as Attempt;
}

export function QuizPlayer({quiz, locale}: {quiz: QuizSummary; locale: 'gu' | 'en'}) {
  const gu = locale === 'gu';
  const key = `gsp:quiz:${locale}:${quiz.slug}`;
  const [attempt, setAttempt] = useState<Attempt>();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [missed, setMissed] = useState(false);
  const lock = useRef(false);
  const startKey = useRef<{operation: string; id: string}>(null);
  const localDeadline = useRef(0);
  const legend = useRef<HTMLLegendElement>(null);
  const question = attempt?.questions?.[index];
  const format = new Intl.NumberFormat(gu ? 'gu-IN-u-nu-gujr' : 'en-IN', {maximumFractionDigits: 2});

  const apply = useCallback((data: Attempt, reset = false) => {
    if (data.deadline) localDeadline.current = performance.now() + Date.parse(data.deadline) - Date.parse(data.serverTime);
    setAttempt(data);
    setAnswers(data.selections);
    if (reset) {
      setIndex(0);
      setMissed(false);
    }
    try { sessionStorage.setItem(key, data.id); } catch { /* The current page still works. */ }
  }, [key]);

  useEffect(() => {
    let id;
    try { id = sessionStorage.getItem(key); } catch { return; }
    if (!id || !/^[a-f0-9-]{36}$/.test(id)) return;
    let active = true;
    attemptRequest(`/api/quizzes/attempts/${id}/state`).then(data => {
      if (active && !lock.current && !startKey.current) apply(data, true);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [key, apply]);

  const persist = useCallback(async (operation: 'answers' | 'submit' | 'state', check?: string) => {
    if (!attempt || lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError(false);
    const url = `/api/quizzes/attempts/${attempt.id}`;
    try {
      const data = operation === 'state'
        ? await attemptRequest(`${url}/state`)
        : await attemptRequest(`${url}/${operation}`, operation === 'submit' ? 'POST' : 'PUT', {version: attempt.version, answers, check});
      apply(data);
      return true;
    } catch (cause) {
      setError(true);
      if (cause instanceof Error && cause.message === 'conflict') {
        try {
          const latest = await attemptRequest(`${url}/state`);
          setAttempt(latest);
          if (latest.result) setAnswers(latest.selections);
        } catch { /* Answers stay on the device for retry. */ }
      }
      return false;
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }, [attempt, answers, apply]);

  useEffect(() => {
    if (!attempt || attempt.mode !== 'TIMED' || attempt.result || busy || error ||
      JSON.stringify(answers) === JSON.stringify(attempt.selections)) return;
    const save = setTimeout(() => void persist('answers'), 500);
    return () => clearTimeout(save);
  }, [attempt, answers, busy, error, persist]);

  useEffect(() => {
    if (!attempt?.deadline || attempt.result) return;
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((localDeadline.current - performance.now()) / 1000));
      setSeconds(next);
      if (!next) {
        clearInterval(timer);
        void persist('state');
      }
    }, 250);
    return () => clearInterval(timer);
  }, [attempt, persist]);

  useEffect(() => { if (question) legend.current?.focus(); }, [question]);

  async function start(mode: Attempt['mode'], retry?: string) {
    if (lock.current) return;
    const operation = `${mode}:${retry ?? ''}`;
    const requestId = startKey.current?.operation === operation ? startKey.current.id : crypto.randomUUID();
    startKey.current = {operation, id: requestId};
    lock.current = true;
    setBusy(true);
    setError(false);
    try {
      apply(await attemptRequest(`/api/quizzes/${locale}/${quiz.slug}/attempts`, 'POST', {mode, requestId, retry}), true);
      setSeconds(null);
      startKey.current = null;
    } catch { setError(true); }
    finally {
      setBusy(false);
      lock.current = false;
    }
  }

  async function go(target: number) {
    if (busy || target === index) return;
    if (attempt?.mode === 'TIMED' && JSON.stringify(attempt.selections) !== JSON.stringify(answers) && !await persist('answers')) return;
    setIndex(target);
  }

  const errorMessage = error && <p role="alert" className="public-empty">
    {gu ? 'ફેરફાર સાચવી શકાયો નથી. ફરી પ્રયાસ કરો.' : 'The action could not be saved. Try again.'}
  </p>;
  if (!attempt) return <div className="quiz-player">{errorMessage}<div className="article-action-row">
    <button className="public-button" type="button" disabled={busy} onClick={() => void start('PRACTICE')}>{gu ? 'અભ્યાસ શરૂ કરો' : 'Start practice'}</button>
    {!!quiz.minutes && <button className="public-button secondary" type="button" disabled={busy} onClick={() => void start('TIMED')}>
      {gu ? 'સમયબદ્ધ પરીક્ષા' : 'Timed exam'} · {format.format(quiz.minutes)} {gu ? 'મિનિટ' : 'min'}
    </button>}
  </div></div>;

  if (attempt.result) {
    const result = attempt.result;
    const stats = [[gu ? 'ગુણ' : 'Score', `${format.format(result.score)} / ${format.format(result.total)}`],
      [gu ? 'સાચા' : 'Correct', format.format(result.correct)], [gu ? 'ખોટા' : 'Incorrect', format.format(result.incorrect)],
      [gu ? 'જવાબ બાકી' : 'Unanswered', format.format(result.unanswered)]];
    return <section className="quiz-player" aria-label={gu ? 'પરિણામ' : 'Results'}>
      <h2>{gu ? 'તમારું પરિણામ' : 'Your results'}</h2>{errorMessage}
      <dl className="quiz-score">{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="article-action-row">
        <button className="public-button" type="button" disabled={busy} onClick={() => void start(attempt.mode)}>{gu ? 'ફરી આખી ક્વિઝ આપો' : 'Retake complete quiz'}</button>
        {result.incorrect > 0 && <button className="public-button secondary" type="button" disabled={busy} onClick={() => void start('PRACTICE', attempt.id)}>
          {gu ? 'સ્પષ્ટતા સાથે ખોટા પ્રશ્નો ફરી આપો' : 'Retry incorrect questions'}
        </button>}
        <button className="public-button secondary" type="button" aria-pressed={missed} onClick={() => setMissed(!missed)}>
          {gu ? 'ખોટા કે બાકી પ્રશ્નો' : 'Missed or skipped only'}
        </button>
      </div>
      {result.review.map((item, position) => {
        const correct = item.selected === item.correct;
        if (missed && correct) return null;
        return <details className="quiz-review" key={item.id}>
          <summary>{format.format(position + 1)}. {item.prompt}
            <span data-result={item.selected === null ? 'unanswered' : correct ? 'correct' : 'incorrect'}>
              {item.selected === null ? (gu ? 'જવાબ બાકી' : 'Unanswered') : correct ? (gu ? 'સાચો' : 'Correct') : (gu ? 'ખોટો' : 'Incorrect')}
            </span>
          </summary>
          <p>{gu ? 'તમારો જવાબ' : 'Your answer'} · {item.selected === null ? '—' : item.options[item.selected]}</p>
          <p>{gu ? 'સાચો જવાબ' : 'Correct answer'} · {item.options[item.correct]}</p>
          <p>{item.explanation}</p><a href={item.source} rel="noopener noreferrer">{gu ? 'સત્તાવાર સંદર્ભ' : 'Official reference'}</a>
        </details>;
      })}
    </section>;
  }

  if (!question || !attempt.questions) return null;
  const total = attempt.questions.length;
  const answered = Object.keys(answers).length;
  const time = seconds ?? Math.max(0, Math.ceil((Date.parse(attempt.deadline ?? '') - Date.parse(attempt.serverTime)) / 1000));
  const label = gu ? 'પ્રશ્ન' : 'Question';
  return <section className="quiz-player">
    {errorMessage}
    <div className="quiz-progress">
      <span>{format.format(answered)} / {format.format(total)} {gu ? 'જવાબ આપ્યા' : 'answered'}</span>
      {attempt.deadline && <span role="timer">{Math.floor(time / 60)}:{String(time % 60).padStart(2, '0')}</span>}
      <progress value={answered} max={total} aria-label={gu ? 'ક્વિઝ પ્રગતિ' : 'Quiz progress'}/>
    </div>
    <nav className="quiz-question-nav" aria-label={gu ? 'પ્રશ્ન પસંદ કરો' : 'Question navigation'}>
      {attempt.questions.map((item, position) => <button key={item.id} type="button" onClick={() => void go(position)} disabled={busy}
        data-answered={answers[item.id] !== undefined} aria-current={position === index ? 'step' : undefined}
        aria-label={`${label} ${format.format(position + 1)}, ${answers[item.id] !== undefined ? (gu ? 'જવાબ આપ્યો' : 'answered') : (gu ? 'જવાબ બાકી' : 'unanswered')}`}>
        {format.format(position + 1)}{answers[item.id] !== undefined && <span aria-hidden> ✓</span>}
      </button>)}
    </nav>
    <fieldset className="quiz-options" disabled={busy || (!!attempt.deadline && time === 0)}>
      <legend ref={legend} tabIndex={-1}>{format.format(index + 1)}. {question.prompt}</legend>
      {question.options.map((option, position) => <label key={position}>
        <input type="radio" name={question.id} checked={answers[question.id] === position}
          onChange={() => setAnswers(previous => ({...previous, [question.id]: position}))}/>
        {option}
      </label>)}
    </fieldset>
    {attempt.feedback?.id === question.id && <div className="public-empty">
      <strong>{attempt.feedback.options[attempt.feedback.correct]}</strong><p>{attempt.feedback.explanation}</p>
      <a href={attempt.feedback.source} rel="noopener noreferrer">{gu ? 'સત્તાવાર સંદર્ભ' : 'Official reference'}</a>
    </div>}
    <div className="article-action-row">
      {index > 0 && <button type="button" className="public-button secondary" disabled={busy}
        onClick={() => void go(index - 1)}>{gu ? 'પાછળ' : 'Previous'}</button>}
      {attempt.mode === 'PRACTICE' && answers[question.id] !== undefined && <button className="public-button secondary" type="button" disabled={busy}
        onClick={() => void persist('answers', question.id)}>{gu ? 'જવાબ તપાસો' : 'Check answer'}</button>}
      {index < total - 1 && <button type="button" className="public-button secondary" disabled={busy}
        onClick={() => void go(index + 1)}>{gu ? 'આગળ' : 'Next'}</button>}
      <button type="button" className="public-button" disabled={busy} onClick={() => void persist(time === 0 ? 'state' : 'submit')}>
        {gu ? 'પરિણામ જુઓ' : 'Submit and see results'}
      </button>
    </div>
  </section>;
}
