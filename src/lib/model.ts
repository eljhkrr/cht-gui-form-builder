/** Text in one or more languages, keyed by language code. */
export type Text = Record<string, string>;

export type QuestionType =
  | 'text' | 'long_text' | 'integer' | 'decimal' | 'yes_no' | 'select_one'
  | 'select_multiple' | 'date' | 'phone' | 'photo' | 'note';

export type RuleOp =
  | 'is' | 'is_not' | 'includes' | 'not_includes'
  | 'eq' | 'gt' | 'gte' | 'lt' | 'lte' | 'answered' | 'not_answered';

export interface Option {
  id: string;
  label: Text;
  /** Stored value. Unset until the form is first downloaded; derived from the label until then. */
  value?: string;
}

export interface Rule {
  id: string;
  questionId: string;
  op: RuleOp;
  /** An option id for choice questions, a number (as typed) for number questions. */
  value: string;
}

export interface Condition {
  match: 'all' | 'any';
  rules: Rule[];
}

export interface Question {
  id: string;
  type: QuestionType;
  label: Text;
  hint: Text;
  required: boolean;
  /** Field name. Unset until the form is first downloaded; derived from the label until then. */
  name?: string;
  options: Option[];
  min?: number;
  max?: number;
  dateLimit?: 'past' | 'future';
  errorText: Text;
  condition?: Condition;
}

export interface Page {
  id: string;
  title: Text;
  name?: string;
  questions: Question[];
  condition?: Condition;
}

export interface Subject {
  kind: 'person' | 'place' | 'none';
  sex: 'any' | 'female' | 'male';
  ageUnit: 'years' | 'months';
  ageMin?: number;
  ageMax?: number;
  /** CHT contact type id. */
  personType: string;
  placeType: string;
}

export interface FormDef {
  schema: 1;
  id: string;
  title: Text;
  /** CHT form id. Unset until first download; derived from the title until then. */
  formId?: string;
  /** Language codes. The first one is the default. */
  languages: string[];
  subject: Subject;
  icon: string;
  summary: boolean;
  pages: Page[];
  updatedAt: number;
}

export const QUESTION_TYPES: { type: QuestionType; title: string; help: string }[] = [
  { type: 'yes_no', title: 'Yes or No', help: 'A simple yes/no answer' },
  { type: 'select_one', title: 'Choose one', help: 'Pick one answer from a list' },
  { type: 'select_multiple', title: 'Choose many', help: 'Tick every answer that applies' },
  { type: 'integer', title: 'Number', help: 'Whole numbers, like 3 or 120' },
  { type: 'decimal', title: 'Measurement', help: 'Numbers with decimals, like 36.7' },
  { type: 'date', title: 'Date', help: 'Pick a day from a calendar' },
  { type: 'text', title: 'Short text', help: 'A name or a few words' },
  { type: 'long_text', title: 'Long text', help: 'Comments and longer notes' },
  { type: 'phone', title: 'Phone number', help: 'Checked that it is a real number' },
  { type: 'photo', title: 'Photo', help: 'Take or choose a picture' },
  { type: 'note', title: 'Message', help: 'Show advice. No answer needed' },
];

export const typeTitle = (type: QuestionType) => QUESTION_TYPES.find(t => t.type === type)!.title;
export const hasOptions = (type: QuestionType) =>
  type === 'yes_no' || type === 'select_one' || type === 'select_multiple';
export const isNumber = (type: QuestionType) => type === 'integer' || type === 'decimal';

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const newQuestion = (type: QuestionType, yesNo: [Text, Text]): Question => ({
  id: newId(),
  type,
  label: {},
  hint: {},
  required: type !== 'note' && type !== 'long_text' && type !== 'photo',
  errorText: {},
  options: type === 'yes_no'
    ? [{ id: newId(), value: 'yes', label: yesNo[0] }, { id: newId(), value: 'no', label: yesNo[1] }]
    : hasOptions(type)
      ? [{ id: newId(), label: {} }, { id: newId(), label: {} }]
      : [],
});

export const newPage = (): Page => ({ id: newId(), title: {}, questions: [] });

export const newForm = (language = 'en'): FormDef => ({
  schema: 1,
  id: newId(),
  title: {},
  languages: [language],
  subject: { kind: 'person', sex: 'any', ageUnit: 'years', personType: 'person', placeType: 'clinic' },
  icon: '',
  summary: true,
  pages: [newPage()],
  updatedAt: Date.now(),
});

/** Text in the wanted language, falling back to the form's default language. */
export const textIn = (text: Text, language: string, languages: string[]) =>
  text[language]?.trim() || text[languages[0]]?.trim() || '';

export const allQuestions = (form: FormDef) => form.pages.flatMap(p => p.questions);

/** Questions whose answers can control whether something later is shown. */
export const questionsBefore = (form: FormDef, targetId: string): Question[] => {
  const before: Question[] = [];
  for (const page of form.pages) {
    if (page.id === targetId) {
      return before;
    }
    for (const question of page.questions) {
      if (question.id === targetId) {
        return before;
      }
      if (question.type !== 'note') {
        before.push(question);
      }
    }
  }
  return before;
};

/** A copy with new ids and unlocked names, so it becomes a separate form in CHT. */
export const copyForm = (form: FormDef): FormDef => {
  const ids = new Map<string, string>();
  const fresh = (id: string) => {
    ids.set(id, newId());
    return ids.get(id)!;
  };
  const copy = structuredClone(form);
  copy.id = newId();
  delete copy.formId;
  copy.updatedAt = Date.now();
  for (const language of copy.languages) {
    if (copy.title[language]) {
      copy.title[language] += ' (2)';
    }
  }
  for (const page of copy.pages) {
    page.id = fresh(page.id);
    for (const question of page.questions) {
      question.id = fresh(question.id);
      question.options.forEach(o => o.id = fresh(o.id));
    }
  }
  for (const item of copy.pages.flatMap(p => [p, ...p.questions])) {
    for (const rule of item.condition?.rules ?? []) {
      rule.id = newId();
      rule.questionId = ids.get(rule.questionId) ?? rule.questionId;
      rule.value = ids.get(rule.value) ?? rule.value;
    }
  }
  return copy;
};

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const asText = (v: unknown): Text => isRecord(v)
  ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string'))
  : {};
const asString = (v: unknown, fallback: string) => typeof v === 'string' ? v : fallback;
const asNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const asArray = (v: unknown): Record<string, unknown>[] => Array.isArray(v) ? v.filter(isRecord) : [];
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? v as T : fallback;
const asName = (v: unknown) => typeof v === 'string' && /^[a-z_][a-z0-9_]*$/i.test(v) ? v : undefined;
const RULE_OPS: RuleOp[] =
  ['is', 'is_not', 'includes', 'not_includes', 'eq', 'gt', 'gte', 'lt', 'lte', 'answered', 'not_answered'];

const readCondition = (v: unknown): Condition | undefined => {
  if (!isRecord(v)) {
    return undefined;
  }
  const rules = asArray(v.rules).map(r => ({
    id: asString(r.id, newId()),
    questionId: asString(r.questionId, ''),
    op: oneOf(r.op, RULE_OPS, 'answered'),
    value: asString(r.value, ''),
  }));
  return rules.length ? { match: oneOf(v.match, ['all', 'any'], 'all'), rules } : undefined;
};

/** Rebuilds a form from untrusted JSON (a file or browser storage). Returns null if it is not a form. */
export const readForm = (v: unknown): FormDef | null => {
  if (!isRecord(v) || v.schema !== 1 || !Array.isArray(v.pages)) {
    return null;
  }
  const base = newForm();
  const subject = isRecord(v.subject) ? v.subject : {};
  const languages = Array.isArray(v.languages)
    ? [...new Set(v.languages.filter((l): l is string => typeof l === 'string' && /^[a-z]{2,3}$/.test(l)))]
    : [];
  const pages = asArray(v.pages).map((p): Page => ({
    id: asString(p.id, newId()),
    title: asText(p.title),
    name: asName(p.name),
    condition: readCondition(p.condition),
    questions: asArray(p.questions)
      .filter(q => QUESTION_TYPES.some(t => t.type === q.type))
      .map((q): Question => ({
        id: asString(q.id, newId()),
        type: q.type as QuestionType,
        label: asText(q.label),
        hint: asText(q.hint),
        required: q.required === true,
        name: asName(q.name),
        options: asArray(q.options).map(o => ({
          id: asString(o.id, newId()),
          label: asText(o.label),
          value: typeof o.value === 'string' && /^[a-z0-9_]+$/i.test(o.value) ? o.value : undefined,
        })),
        min: asNumber(q.min),
        max: asNumber(q.max),
        dateLimit: q.dateLimit === 'past' || q.dateLimit === 'future' ? q.dateLimit : undefined,
        errorText: asText(q.errorText),
        condition: readCondition(q.condition),
      })),
  }));
  return {
    schema: 1,
    id: asString(v.id, base.id),
    title: asText(v.title),
    formId: asName(v.formId),
    languages: languages.length ? languages : base.languages,
    subject: {
      kind: oneOf(subject.kind, ['person', 'place', 'none'], 'person'),
      sex: oneOf(subject.sex, ['any', 'female', 'male'], 'any'),
      ageUnit: oneOf(subject.ageUnit, ['years', 'months'], 'years'),
      ageMin: asNumber(subject.ageMin),
      ageMax: asNumber(subject.ageMax),
      personType: asString(subject.personType, 'person'),
      placeType: asString(subject.placeType, 'clinic'),
    },
    icon: asString(v.icon, ''),
    summary: v.summary !== false,
    pages: pages.length ? pages : base.pages,
    updatedAt: asNumber(v.updatedAt) ?? Date.now(),
  };
};
