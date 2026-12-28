import type { FormDef } from './model.ts';

/** Names CHT gives meaning to, or that the exported form already uses for its own fields. */
const RESERVED = new Set([
  'data', 'inputs', 'meta', 'instanceid', 'source', 'source_id', 'task_id', 'contact', 'parent', 'user',
  '_id', 'id', 'name', 'type', 'form', 'fields', 'sex', 'date_of_birth', 'patient_id', 'patient_uuid', 'patient_name',
  'patient_age_in_years', 'place_id', 'place_name', 'case_id', 'group_summary', 'r_subject', 'errors', 'content_type',
]);

export const slug = (text: string, maxLength = 40) => {
  let s = text
    .replace(/\[(name|age)\]/gi, ' ')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (s.length > maxLength) {
    const cut = s.lastIndexOf('_', maxLength);
    s = s.slice(0, cut > maxLength / 2 ? cut : maxLength);
  }
  return s;
};

export const fieldSlug = (text: string, fallback: string) => {
  const s = slug(text) || fallback;
  return /^[0-9]/.test(s) || RESERVED.has(s) ? `q_${s}` : s;
};

const unique = (wanted: string, used: Set<string>) => {
  let name = wanted;
  for (let i = 2; used.has(name.toLowerCase()); i++) {
    name = `${wanted}_${i}`;
  }
  used.add(name.toLowerCase());
  return name;
};

export interface Names {
  formId: string;
  /** Page and question ids to field names. */
  fields: Map<string, string>;
  /** Option ids to stored values. */
  options: Map<string, string>;
  /** Every field name in use, so the export can add helper fields safely. */
  used: Set<string>;
}

/**
 * Works out technical names so authors never have to. Names already locked by an earlier download win,
 * so data collected before and after an edit stays in the same field.
 */
export const assignNames = (form: FormDef): Names => {
  const language = form.languages[0];
  const used = new Set(RESERVED);
  const fields = new Map<string, string>();
  const options = new Map<string, string>();
  const items = form.pages.flatMap((page, i) => [
    { item: page, fallback: `page_${i + 1}` },
    ...page.questions.map(item => ({ item, fallback: 'question' })),
  ]);
  for (const { item } of items) {
    if (item.name) {
      fields.set(item.id, unique(item.name, used));
    }
  }
  for (const { item, fallback } of items) {
    if (!item.name) {
      const label = 'title' in item ? item.title : item.label;
      fields.set(item.id, unique(fieldSlug(label[language] ?? '', fallback), used));
    }
  }
  for (const question of form.pages.flatMap(p => p.questions)) {
    const usedValues = new Set<string>();
    const locked = question.options.filter(o => o.value);
    const open = question.options.filter(o => !o.value);
    locked.forEach(o => options.set(o.id, unique(o.value!, usedValues)));
    open.forEach(o => options.set(o.id, unique(slug(o.label[language] ?? '') || 'option', usedValues)));
  }
  return {
    formId: form.formId ?? (slug(form.title[language] ?? '').replace(/^(?=[0-9])/, 'form_') || 'untitled_form'),
    fields,
    options,
    used,
  };
};

/** Fixes the technical names in place. Called on download. */
export const lockNames = (form: FormDef): FormDef => {
  const names = assignNames(form);
  return {
    ...form,
    formId: names.formId,
    pages: form.pages.map(page => ({
      ...page,
      name: names.fields.get(page.id),
      questions: page.questions.map(question => ({
        ...question,
        name: names.fields.get(question.id),
        options: question.options.map(o => ({ ...o, value: names.options.get(o.id) })),
      })),
    })),
  };
};
