import { defaultError } from './i18n.ts';
import {
  allQuestions, hasOptions, isNumber, textIn,
  type Condition, type FormDef, type Question, type QuestionType, type Rule, type RuleOp,
} from './model.ts';
import type { Names } from './names.ts';

export const OP_TITLES: Record<RuleOp, string> = {
  is: 'is', is_not: 'is not', includes: 'includes', not_includes: 'does not include',
  eq: 'equals', gt: 'is more than', gte: 'is at least', lt: 'is less than', lte: 'is at most',
  answered: 'has an answer', not_answered: 'has no answer',
};

export const opsFor = (type: QuestionType): RuleOp[] => {
  if (type === 'select_multiple') {
    return ['includes', 'not_includes', 'answered', 'not_answered'];
  }
  if (hasOptions(type)) {
    return ['is', 'is_not', 'answered', 'not_answered'];
  }
  return isNumber(type) ? ['gt', 'gte', 'lt', 'lte', 'eq', 'answered', 'not_answered'] : ['answered', 'not_answered'];
};

export const opNeedsValue = (op: RuleOp) => op !== 'answered' && op !== 'not_answered';

const NUMBER_OPS: Partial<Record<RuleOp, string>> = { eq: '=', gt: '>', gte: '>=', lt: '<', lte: '<=' };

/** XPath has no exponent notation, so 1e-7 must be written out. */
export const xpathNumber = (n: number) =>
  /e/i.test(String(n)) ? n.toFixed(20).replace(/\.?0+$/, '') : String(n);

const ruleToXPath = (rule: Rule, names: Names): string => {
  const field = `\${${names.fields.get(rule.questionId)}}`;
  const option = `'${names.options.get(rule.value)}'`;
  switch (rule.op) {
  case 'answered': return `${field} != ''`;
  case 'not_answered': return `${field} = ''`;
  case 'is': return `${field} = ${option}`;
  // "is not" waits for an answer, so follow-ups do not flash up before the first question is answered.
  case 'is_not': return `(${field} != '' and ${field} != ${option})`;
  case 'includes': return `selected(${field}, ${option})`;
  case 'not_includes': return `(${field} != '' and not(selected(${field}, ${option})))`;
  default: return `(${field} != '' and ${field} ${NUMBER_OPS[rule.op]} ${xpathNumber(Number(rule.value))})`;
  }
};

export const conditionToXPath = (condition: Condition | undefined, names: Names): string =>
  (condition?.rules ?? []).map(r => ruleToXPath(r, names)).join(condition?.match === 'any' ? ' or ' : ' and ');

export const constraintToXPath = (q: Question): string => {
  if (q.type === 'phone') {
    return 'true()';
  }
  if (q.type === 'date') {
    return q.dateLimit === 'past' ? '. <= today()' : q.dateLimit === 'future' ? '. >= today()' : '';
  }
  if (!isNumber(q.type)) {
    return '';
  }
  return [
    q.min !== undefined && `. >= ${xpathNumber(q.min)}`,
    q.max !== undefined && `. <= ${xpathNumber(q.max)}`,
  ].filter(Boolean).join(' and ');
};

/* The same rules, evaluated in the browser for the live preview. */

/** Answers by question id. Choice answers are option ids. */
export type Answers = Record<string, string | string[] | undefined>;

export const isAnswered = (answer: Answers[string]) => Array.isArray(answer) ? answer.length > 0 : !!answer?.trim();

const ruleHolds = (rule: Rule, answers: Answers): boolean => {
  const answer = answers[rule.questionId];
  if (rule.op === 'not_answered') {
    return !isAnswered(answer);
  }
  if (!isAnswered(answer)) {
    return false;
  }
  const n = Number(answer);
  const v = Number(rule.value);
  switch (rule.op) {
  case 'is': return answer === rule.value;
  case 'is_not': return answer !== rule.value;
  case 'includes': return !!answer?.includes(rule.value);
  case 'not_includes': return !answer?.includes(rule.value);
  case 'eq': return n === v;
  case 'gt': return n > v;
  case 'gte': return n >= v;
  case 'lt': return n < v;
  case 'lte': return n <= v;
  default: return true;
  }
};

const holds = (condition: Condition | undefined, answers: Answers) => !condition?.rules.length
  || (condition.match === 'any'
    ? condition.rules.some(r => ruleHolds(r, answers))
    : condition.rules.every(r => ruleHolds(r, answers)));

/** Which pages and questions are showing. Answers to hidden questions count as empty, as they do in CHT. */
export const visibleItems = (form: FormDef, answers: Answers): { visible: Set<string>; active: Answers } => {
  const visible = new Set<string>();
  const active: Answers = {};
  for (const page of form.pages) {
    if (!holds(page.condition, active)) {
      continue;
    }
    visible.add(page.id);
    for (const question of page.questions) {
      if (holds(question.condition, active)) {
        visible.add(question.id);
        active[question.id] = answers[question.id];
      }
    }
  }
  return { visible, active };
};

export const localToday = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/** The problem with an answer, or '' if it is fine. */
export const answerProblem = (q: Question, answer: Answers[string], language: string, languages: string[]): string => {
  if (q.type === 'note') {
    return '';
  }
  if (!isAnswered(answer)) {
    return q.required ? 'This question needs an answer.' : '';
  }
  const value = String(answer);
  const broken = isNumber(q.type)
    ? (q.min !== undefined && Number(value) < q.min) || (q.max !== undefined && Number(value) > q.max)
    : q.type === 'date'
      ? (q.dateLimit === 'past' && value > localToday()) || (q.dateLimit === 'future' && value < localToday())
      : q.type === 'phone' && !/^\+?[\d\s()-]{7,}$/.test(value);
  if (broken) {
    return textIn(q.errorText, language, languages) || defaultError(q, language);
  }
  return q.type === 'integer' && !Number.isInteger(Number(value)) ? 'Please enter a whole number.' : '';
};

/** Drops rules that point at a deleted question or option. */
export const pruneRules = (form: FormDef): FormDef => {
  const questions = new Map(allQuestions(form).map(q => [q.id, q]));
  const prune = <T extends { condition?: Condition }>(item: T): T => {
    if (!item.condition) {
      return item;
    }
    const rules = item.condition.rules.filter(r => {
      const q = questions.get(r.questionId);
      return !r.questionId || (q && (!r.value || !hasOptions(q.type) || q.options.some(o => o.id === r.value)));
    });
    return { ...item, condition: rules.length ? { ...item.condition, rules } : undefined };
  };
  return { ...form, pages: form.pages.map(p => ({ ...prune(p), questions: p.questions.map(prune) })) };
};
