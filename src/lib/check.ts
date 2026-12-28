import { languageName } from './i18n.ts';
import { opNeedsValue } from './logic.ts';
import {
  allQuestions, hasOptions, isNumber, questionsBefore, textIn, type Condition, type FormDef, type Text,
} from './model.ts';

export interface Issue {
  level: 'error' | 'warning';
  message: string;
  /** Where to go to fix it: a question or page id, or the "about" step. */
  target: string;
}

/** Plain-language problems. Errors block the download; warnings do not. */
export const checkForm = (form: FormDef): Issue[] => {
  const issues: Issue[] = [];
  const add = (level: Issue['level'], target: string, message: string) => issues.push({ level, target, message });
  const main = (text: Text) => text[form.languages[0]]?.trim() ?? '';

  if (!main(form.title)) {
    add('error', 'about', 'Give your form a name.');
  }
  const { kind, ageMin, ageMax, placeType, personType } = form.subject;
  if (kind === 'person' && ageMin !== undefined && ageMax !== undefined && ageMin > ageMax) {
    add('error', 'about', 'The youngest age is higher than the oldest age.');
  }
  if (kind !== 'none' && !/^[\w-]+$/.test(kind === 'person' ? personType : placeType)) {
    add('error', 'about', `Say which type of ${kind} this form is about.`);
  }
  if (!allQuestions(form).some(q => q.type !== 'note')) {
    add('error', 'questions', 'Add at least one question.');
  }

  const checkCondition = (id: string, where: string, condition?: Condition) => {
    if (!condition) {
      return;
    }
    const before = new Set(questionsBefore(form, id).map(q => q.id));
    for (const rule of condition.rules) {
      if (!rule.questionId) {
        add('error', id, `${where}: finish the “show only if” rule.`);
      } else if (!before.has(rule.questionId)) {
        add('error', id, `${where}: its “show only if” rule uses a question that comes later. Move that question up.`);
      } else if (opNeedsValue(rule.op) && (!rule.value.trim())) {
        add('error', id, `${where}: choose an answer in the “show only if” rule.`);
      }
    }
  };

  form.pages.forEach((page, pageIndex) => {
    const pageName = main(page.title) ? `Page “${main(page.title)}”` : `Page ${pageIndex + 1}`;
    if (!page.questions.length && form.pages.length > 1) {
      add('warning', page.id, `${pageName} is empty, so it will be left out.`);
    }
    checkCondition(page.id, pageName, page.condition);
    page.questions.forEach((q, index) => {
      const where = main(q.label) ? `“${main(q.label)}”` : `${pageName}, question ${index + 1}`;
      if (!main(q.label)) {
        add('error', q.id, `${where}: write the ${q.type === 'note' ? 'message' : 'question'}.`);
      }
      if (hasOptions(q.type)) {
        const labels = q.options.map(o => main(o.label));
        if (!labels.length) {
          add('error', q.id, `${where}: add some answers to choose from.`);
        } else if (labels.some(l => !l)) {
          add('error', q.id, `${where}: fill in or remove the empty answer.`);
        }
        const filled = labels.filter(Boolean).map(l => l.toLowerCase());
        if (new Set(filled).size < filled.length) {
          add('error', q.id, `${where}: two answers are the same.`);
        }
      }
      if (isNumber(q.type) && q.min !== undefined && q.max !== undefined && q.min > q.max) {
        add('error', q.id, `${where}: the lowest number is higher than the highest number.`);
      }
      checkCondition(q.id, where, q.condition);
    });
  });

  for (const language of form.languages.slice(1)) {
    const texts: Text[] = [
      form.title,
      ...form.pages.flatMap(p => [
        p.title,
        ...p.questions.flatMap(q => [q.label, q.hint, ...q.options.map(o => o.label)]),
      ]),
    ];
    const missing = texts.filter(t => main(t) && !t[language]?.trim()).length;
    if (missing) {
      const shown = textIn(form.title, form.languages[0], form.languages) && languageName(form.languages[0]);
      add('warning', 'translate:' + language,
        `${missing} ${missing === 1 ? 'text is' : 'texts are'} not translated to ${languageName(language)}. `
        + `${shown || 'The main language'} will show instead.`);
    }
  }
  return issues;
};
