export type QuizLocale = 'gu' | 'en';
export type QuestionText = {prompt: string; options: [string, string, string, string]; explanation: string};
export type QuestionContent = Record<QuizLocale, QuestionText> & {
  correct: number; source: string; difficulty: 'easy' | 'medium' | 'hard';
};
export type QuizDraft = Record<QuizLocale, {title: string; description: string}> & {
  minutes: number; penalty: number; questionIds: string[];
  taxonomyIds: string[]; articleId: string | null;
};
export type QuizSnapshot = Omit<QuizDraft, 'questionIds'> & {
  questions: Array<QuestionContent & {id: string}>;
};

export const quizUuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const quizSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function correctQuizAnswer(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3;
}

export function extractQuizCandidates(markdown: string) {
  const candidates: QuestionText[] = [];
  let prompt = '';
  let options = new Map<string, string>();
  const flush = () => {
    const ordered = ['A', 'B', 'C', 'D'].map(letter => options.get(letter) ?? '');
    if (prompt && ordered.every(Boolean) && candidates.length < 25) {
      candidates.push({prompt, options: ordered as QuestionText['options'], explanation: ''});
    }
  };
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim().replace(/^#{1,6}\s+/, '').replace(/^[-*+]\s+/, '')
      .replace(/^(?:\*\*|__)(.+?)(?:\*\*|__)/, '$1').trim();
    const option = /^(?:\(([A-D])\)|([A-D])[.):])\s*(.+)$/i.exec(line);
    if (option && prompt) {
      const letter = (option[1] ?? option[2]).toUpperCase();
      if (options.has(letter)) options = new Map();
      options.set(letter, option[3].trim().slice(0, 400));
      continue;
    }
    const heading = /^(?:(?:Q(?:uestion)?|પ્રશ્ન)\s*)?[\d૦-૯]+[.):]\s*(.+)$/iu.exec(line);
    if (heading || (/^#+\s/.test(raw.trim()) && prompt)) {
      flush();
      prompt = heading?.[1].trim().slice(0, 1000) ?? '';
      options = new Map();
    }
  }
  flush();
  return candidates;
}

export function scoreQuiz(snapshot: QuizSnapshot, questionIds: string[], selections: Record<string, number>, locale: QuizLocale) {
  const questions = snapshot.questions.filter(question => questionIds.includes(question.id));
  const review = questions.map(question => ({
    id: question.id,
    ...question[locale],
    source: question.source,
    correct: question.correct,
    selected: correctQuizAnswer(selections[question.id]) ? selections[question.id] : null
  }));
  const correct = review.filter(question => question.selected === question.correct).length;
  const unanswered = review.filter(question => question.selected === null).length;
  const incorrect = review.length - correct - unanswered;
  return {correct, incorrect, unanswered, total: review.length, score: (correct * 100 - incorrect * snapshot.penalty) / 100, review};
}
