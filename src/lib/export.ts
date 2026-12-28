import { strToU8, zipSync, type Zippable } from 'fflate';
import { defaultError, phrase } from './i18n.ts';
import { conditionToXPath, constraintToXPath } from './logic.ts';
import {
  hasOptions, textIn, type FormDef, type Question, type QuestionType, type Text,
} from './model.ts';
import { assignNames, lockNames, type Names } from './names.ts';
import { writeXlsx, type Sheet } from './xlsx.ts';

type Row = Record<string, string>;

const XLS_TYPES: Record<QuestionType, string> = {
  text: 'text', long_text: 'text', integer: 'integer', decimal: 'decimal', yes_no: 'select_one',
  select_one: 'select_one', select_multiple: 'select_multiple', date: 'date', phone: 'string', photo: 'image',
  note: 'note',
};
const APPEARANCES: Partial<Record<QuestionType, string>> = {
  long_text: 'multiline', phone: 'numbers tel', yes_no: 'columns',
};

const subjectName = (form: FormDef) => ({ person: '${patient_name}', place: '${place_name}', none: '' })[form.subject.kind];

/** Replaces [name] and [age], and stops a typed "${" from being read as a field reference. */
const fillTokens = (form: FormDef, text: string) => text
  .replace(/\$\{/g, '$ {')
  .replace(/\[name\]/gi, subjectName(form))
  .replace(/\[age\]/gi, form.subject.kind === 'person' ? '${patient_age_in_years}' : '')
  .trim();

const localized = (form: FormDef, column: string, text: Text): Row => Object.fromEntries(
  form.languages.map(l => [`${column}::${l}`, fillTokens(form, textIn(text, l, form.languages))])
);
const sameEverywhere = (form: FormDef, column: string, value: string): Row =>
  Object.fromEntries(form.languages.map(l => [`${column}::${l}`, value]));

const subjectRows = (form: FormDef): Row[] => {
  const hidden = (name: string): Row => ({ type: 'hidden', name });
  const calculate = (name: string, calculation: string): Row => ({ type: 'calculate', name, calculation });
  const { kind, personType, placeType } = form.subject;
  if (kind === 'none') {
    return [
      { type: 'begin group', name: 'inputs', relevant: 'false()', appearance: 'field-list' },
      { ...hidden('source'), default: 'user' },
      hidden('source_id'),
      { type: 'end group' },
    ];
  }
  const person = kind === 'person';
  return [
    { type: 'begin group', name: 'inputs', relevant: `./source = 'user'`, appearance: 'field-list' },
    { ...hidden('source'), default: 'user' },
    hidden('source_id'),
    hidden('task_id'),
    { type: 'begin group', name: 'contact', ...sameEverywhere(form, 'label', 'Contact') },
    {
      type: 'string', name: '_id', appearance: `select-contact type-${person ? personType : placeType}`,
      ...sameEverywhere(form, 'label', person ? 'Person' : 'Place'),
    },
    hidden('name'),
    ...(person ? [hidden('patient_id'), hidden('date_of_birth'), hidden('sex')] : [hidden('place_id')]),
    { type: 'end group' },
    { type: 'end group' },
    ...(person
      ? [
        calculate('patient_uuid', '../inputs/contact/_id'),
        calculate('patient_id', '../inputs/contact/patient_id'),
        calculate('patient_name', '../inputs/contact/name'),
        calculate(
          'patient_age_in_years',
          `if(../inputs/contact/date_of_birth = '', '', `
          + `floor(difference-in-months(../inputs/contact/date_of_birth, today()) div 12))`
        ),
      ]
      : [
        calculate('place_id', '../inputs/contact/_id'),
        calculate('place_name', '../inputs/contact/name'),
      ]),
  ];
};

const questionRow = (form: FormDef, q: Question, names: Names): Row => {
  const name = names.fields.get(q.id)!;
  const constraint = constraintToXPath(q);
  return {
    type: XLS_TYPES[q.type] + (hasOptions(q.type) ? ` ${name}` : ''),
    name,
    ...localized(form, 'label', q.label),
    ...localized(form, 'hint', q.hint),
    required: q.required && q.type !== 'note' ? 'yes' : '',
    relevant: conditionToXPath(q.condition, names),
    appearance: APPEARANCES[q.type] ?? '',
    // Keeps photos small enough to send over slow connections.
    parameters: q.type === 'photo' ? 'max-pixels=1024' : '',
    constraint,
    ...(constraint && Object.fromEntries(form.languages.map(l => [
      `constraint_message::${l}`,
      fillTokens(form, textIn(q.errorText, l, form.languages)) || defaultError(q, l),
    ]))),
  };
};

/** A last page that repeats the answers, so mistakes are caught before the form is sent. */
const summaryRows = (form: FormDef, names: Names): Row[] => {
  const used = new Set(names.used);
  const helper = (wanted: string) => {
    let name = wanted;
    for (let i = 2; used.has(name); i++) {
      name = `${wanted}_${i}`;
    }
    used.add(name);
    return name;
  };
  const perLanguage = (build: (language: string) => string): Row =>
    Object.fromEntries(form.languages.map(l => [`label::${l}`, build(l)]));
  const label = (text: Text, l: string) => fillTokens(form, textIn(text, l, form.languages));
  const heading = (text: Text, l: string) => label(text, l).replace(/([^?:!.؟।])$/, '$1:');

  const rows: Row[] = [];
  for (const q of form.pages.flatMap(p => p.questions)) {
    if (q.type === 'note' || q.type === 'photo') {
      continue;
    }
    const field = names.fields.get(q.id)!;
    const ref = `\${${field}}`;
    if (!hasOptions(q.type)) {
      rows.push({
        type: 'note', name: helper(`r_${field}`), relevant: `${ref} != ''`,
        ...perLanguage(l => `${heading(q.label, l)} **${ref}**`),
      });
      continue;
    }
    // One line per possible answer keeps the summary translated: fields only store the answer's code.
    const many = q.type === 'select_multiple';
    if (many) {
      rows.push({
        type: 'note', name: helper(`r_${field}`), relevant: `${ref} != ''`,
        ...perLanguage(l => heading(q.label, l)),
      });
    }
    for (const o of q.options) {
      const value = names.options.get(o.id)!;
      rows.push({
        type: 'note', name: helper(`r_${field}_${value}`), relevant: `selected(${ref}, '${value}')`,
        ...perLanguage(l => many ? `• **${label(o.label, l)}**` : `${heading(q.label, l)} **${label(o.label, l)}**`),
      });
    }
  }
  return [
    {
      type: 'begin group', name: 'group_summary', appearance: 'field-list summary',
      ...perLanguage(l => phrase('review', l)),
    },
    ...(form.subject.kind === 'none'
      ? []
      : [{ type: 'note', name: 'r_subject', ...sameEverywhere(form, 'label', `**${subjectName(form)}**`) }]),
    ...rows,
    { type: 'end group' },
  ];
};

const toSheet = (name: string, columns: string[], rows: Row[]): Sheet => ({
  name,
  rows: [columns, ...rows.map(row => columns.map(c => row[c] ?? ''))],
});

export const toXlsForm = (form: FormDef, names = assignNames(form), now = new Date()): Sheet[] => {
  const each = (column: string) => form.languages.map(l => `${column}::${l}`);
  const pages = form.pages.filter(p => p.questions.length);
  const survey = [
    ...subjectRows(form),
    ...pages.flatMap(page => [
      {
        type: 'begin group',
        name: names.fields.get(page.id)!,
        ...localized(form, 'label', page.title),
        relevant: conditionToXPath(page.condition, names),
        appearance: 'field-list',
      },
      ...page.questions.map(q => questionRow(form, q, names)),
      { type: 'end group' },
    ]),
    ...(form.summary ? summaryRows(form, names) : []),
  ];
  const choices = pages.flatMap(p => p.questions).filter(q => hasOptions(q.type)).flatMap(q => q.options.map(o => ({
    list_name: names.fields.get(q.id)!,
    name: names.options.get(o.id)!,
    ...localized(form, 'label', o.label),
  })));
  const version = now.toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
  return [
    toSheet('survey', [
      'type', 'name', ...each('label'), ...each('hint'), 'required', 'relevant', 'appearance', 'constraint',
      ...each('constraint_message'), 'calculation', 'default', 'parameters',
    ], survey),
    toSheet('choices', ['list_name', 'name', ...each('label')], choices),
    toSheet('settings', ['form_title', 'form_id', 'version', 'style', 'path', 'default_language'], [{
      form_title: textIn(form.title, form.languages[0], form.languages),
      form_id: names.formId,
      version,
      style: 'pages',
      path: 'data',
      default_language: form.languages[0],
    }]),
  ];
};

/**
 * When the form is offered. People whose age or sex was never recorded still see it, as the CHT docs recommend.
 * "contact &&" keeps person and place forms off the Reports tab, where there is no contact.
 */
export const contextExpression = (form: FormDef): string => {
  const { kind, sex, ageUnit, ageMin, ageMax, personType, placeType } = form.subject;
  if (kind === 'none') {
    return '!contact';
  }
  const type = kind === 'person' ? personType : placeType;
  const parts = ['contact', `(contact.contact_type || contact.type) === '${type}'`, '!contact.date_of_death'];
  if (kind === 'person') {
    const age = ageUnit === 'months' ? 'ageInMonths(contact)' : 'ageInYears(contact)';
    const limits = [
      ageMin !== undefined && `${age} >= ${ageMin}`,
      ageMax !== undefined && `${age} <= ${ageMax}`,
    ].filter(Boolean);
    if (sex !== 'any') {
      parts.push(`(!contact.sex || contact.sex === '${sex}')`);
    }
    if (limits.length) {
      parts.push(`(!contact.date_of_birth || (${limits.join(' && ')}))`);
    }
  }
  return parts.join(' && ');
};

export const toProperties = (form: FormDef) => ({
  title: form.languages.map(locale => ({ locale, content: textIn(form.title, locale, form.languages) })),
  ...(form.icon.trim() && { icon: form.icon.trim() }),
  ...(form.summary && { hidden_fields: ['group_summary'] }),
  context: {
    person: form.subject.kind === 'person',
    place: form.subject.kind === 'place',
    expression: contextExpression(form),
  },
});

/** Labels CHT uses on the Reports page. Without them it shows raw keys such as "report.visit.page_1.fever". */
export const toReportLabels = (form: FormDef, language: string, names = assignNames(form)): string => {
  const prefix = `report.${names.formId}`;
  const line = (key: string, text: string) =>
    // CHT treats braces in translations as placeholders.
    `${key} = ${text.replace(/\[(name|age)\]/gi, '…').replace(/\{/g, '(').replace(/\}/g, ')').replace(/\\/g, '\\\\').replace(/\s*\n\s*/g, ' ')}`;
  const lines: string[] = [];
  if (form.subject.kind !== 'none') {
    const fields = form.subject.kind === 'person'
      ? { patient_uuid: 'Person', patient_id: 'ID', patient_name: 'Name', patient_age_in_years: 'Age (years)' }
      : { place_id: 'Place', place_name: 'Name' };
    lines.push(...Object.entries(fields).map(([k, v]) => line(`${prefix}.${k}`, v)));
  }
  form.pages.forEach((page, i) => {
    if (!page.questions.length) {
      return;
    }
    const pageKey = `${prefix}.${names.fields.get(page.id)}`;
    lines.push(line(pageKey, textIn(page.title, language, form.languages) || `Page ${i + 1}`));
    page.questions.filter(q => q.type !== 'note').forEach(q =>
      lines.push(line(`${pageKey}.${names.fields.get(q.id)}`, textIn(q.label, language, form.languages))));
  });
  return lines.join('\n') + '\n';
};

const instructions = (form: FormDef, formId: string) => `HOW TO PUT "${
  textIn(form.title, form.languages[0], form.languages)}" INTO CHT

These steps are for the person who manages your CHT configuration project.

1. Copy the "forms" folder from this download into your CHT project folder.
   Only these files are added or replaced:
     forms/app/${formId}.xlsx
     forms/app/${formId}.properties.json

2. Add the lines in each report-labels/messages-XX.properties file to the end of the
   matching translations/messages-XX.properties file in your project. Do not replace
   that file. If it already has lines starting with "report.${formId}.", replace those lines.

3. In the project folder, run (use your own server address, user name and password):

     cht --url=https://USERNAME:PASSWORD@YOUR-CHT-SERVER convert-app-forms upload-app-forms upload-custom-translations -- ${formId}

   Try it on a test server first.

TO CHANGE THE FORM LATER
Open this zip, or ${formId}.xlsx, in the form builder. Changes made to the xlsx in
Excel still work in CHT, but the form builder cannot read them back.

NEEDS: CHT 4.11 or newer (older versions do not check phone numbers). Tested with cht-conf 6.7.
`;

export interface Bundle {
  fileName: string;
  zip: Uint8Array;
  /** The form with its technical names fixed. Save this one. */
  form: FormDef;
}

export const buildFiles = (input: FormDef): { form: FormDef; files: Zippable & Record<string, Uint8Array> } => {
  const form = lockNames(input);
  const names = assignNames(form);
  const files: Record<string, Uint8Array> = {
    [`forms/app/${names.formId}.xlsx`]: writeXlsx(toXlsForm(form, names), form),
    [`forms/app/${names.formId}.properties.json`]: strToU8(JSON.stringify(toProperties(form), null, 2) + '\n'),
    'HOW-TO-INSTALL.txt': strToU8(instructions(form, names.formId)),
  };
  for (const l of form.languages) {
    files[`report-labels/messages-${l}.properties`] = strToU8(toReportLabels(form, l, names));
  }
  return { form, files };
};

export const buildBundle = (input: FormDef): Bundle => {
  const { form, files } = buildFiles(input);
  return { form, fileName: `${form.formId}.zip`, zip: zipSync(files) };
};
