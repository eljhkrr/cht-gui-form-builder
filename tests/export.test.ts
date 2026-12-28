import { strFromU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { checkForm } from '../src/lib/check.ts';
import { buildBundle, contextExpression, toProperties, toReportLabels, toXlsForm } from '../src/lib/export.ts';
import { answerProblem, pruneRules, visibleItems, xpathNumber } from '../src/lib/logic.ts';
import { copyForm, newForm, readForm, type FormDef } from '../src/lib/model.ts';
import { assignNames, lockNames, slug } from '../src/lib/names.ts';
import { TEMPLATES } from '../src/lib/templates.ts';
import { readBuilderFile } from '../src/lib/xlsx.ts';
import { ask, kitchenSink, when } from './sample.ts';

const survey = (form: FormDef) => {
  const [header, ...rows] = toXlsForm(form)[0].rows;
  return rows.map(r => Object.fromEntries(header.map((h, i) => [h, r[i]])));
};
const row = (form: FormDef, name: string) => survey(form).find(r => r.name === name)!;

describe('names', () => {
  it('makes readable names from any text', () => {
    expect(slug('Température (°C)?')).toBe('temperature_c');
    expect(slug('जानकारी')).toBe('');
    expect(slug('a'.repeat(80)).length).toBe(40);
  });

  it('avoids CHT names and duplicates', () => {
    const form = kitchenSink();
    form.pages[2].questions.push(ask('text', 'who2', 'Name'));
    const { fields } = assignNames(form);
    expect(fields.get('sex')).toBe('q_sex');
    expect(fields.get('more')).toBe('q_name');
    expect(fields.get('who2')).toBe('q_name_2');
    expect(new Set(fields.values()).size).toBe(fields.size);
  });

  it('keeps names after download even when wording changes', () => {
    const form = lockNames(kitchenSink());
    form.title.en = 'Renamed';
    form.pages[0].questions[1].label.en = 'Different words';
    form.pages[0].questions[3].options[1].label.en = 'Coughing';
    const names = assignNames(form);
    expect(names.formId).toBe('child_check_up_care_test');
    expect(names.fields.get('days')).toBe('for_how_many_days');
    expect(names.options.get('signs:Cough')).toBe('cough');
  });
});

describe('XLSForm', () => {
  it('writes rules, limits and tokens', () => {
    const form = kitchenSink();
    expect(row(form, 'for_how_many_days')).toMatchObject({
      type: 'integer', required: 'yes', relevant: "${does_have_a_fever} = 'yes'", constraint: '. >= 1 and . <= 30',
    });
    expect(row(form, 'page_2').relevant).toBe("selected(${any_danger_signs}, 'cough')");
    expect(row(form, 'refer_aged_now')['label::en']).toBe('Refer ${patient_name}, aged ${patient_age_in_years}, now!');
    expect(row(form, 'temperature_bad_b')['label::en']).toBe('Temperature $ {bad} & <b>');
  });

  it('falls back to the main language where a translation is missing', () => {
    expect(row(kitchenSink(), 'for_how_many_days')['label::fr']).toBe('For how many days?');
  });

  it('opens and closes every group and skips empty pages', () => {
    for (const form of [kitchenSink(), ...TEMPLATES.map(t => t.create())]) {
      form.pages.push({ id: 'empty', title: { en: 'Nothing here' }, questions: [] });
      const types = survey(form).map(r => r.type);
      expect(types.filter(t => t === 'begin group').length).toBe(types.filter(t => t === 'end group').length);
      expect(row(form, 'nothing_here')).toBeUndefined();
    }
  });

  it('never uses exponent notation, which XPath cannot read', () => {
    expect(xpathNumber(1e-7)).toBe('0.0000001');
    expect(xpathNumber(36.5)).toBe('36.5');
  });
});

describe('properties', () => {
  it('limits who sees the form', () => {
    expect(contextExpression(kitchenSink())).toBe(
      "contact && (contact.contact_type || contact.type) === 'person' && !contact.date_of_death"
      + " && (!contact.sex || contact.sex === 'female')"
      + ' && (!contact.date_of_birth || (ageInYears(contact) >= 0 && ageInYears(contact) <= 60))');
  });

  it('shows forms without a contact on the Reports page only', () => {
    const form = TEMPLATES[2].create();
    expect(toProperties(form).context).toEqual({ person: false, place: false, expression: '!contact' });
  });

  it('labels report fields by their full path', () => {
    expect(toReportLabels(kitchenSink(), 'fr')).toContain('report.child_check_up_care_test.health = Santé\n');
    expect(toReportLabels(kitchenSink(), 'en'))
      .toContain('report.child_check_up_care_test.health.for_how_many_days = For how many days?\n');
    expect(toReportLabels(kitchenSink(), 'en')).not.toMatch(/[{}]/);
  });
});

describe('download and reopen', () => {
  it('round-trips through the zip and the xlsx', () => {
    const { zip, form } = buildBundle(kitchenSink());
    const xlsx = unzipSync(zip)['forms/app/child_check_up_care_test.xlsx'];
    for (const bytes of [zip, xlsx]) {
      const opened = readBuilderFile(bytes);
      expect(opened).toMatchObject({ status: 'ok', editedElsewhere: false });
      expect(JSON.stringify(readForm((opened as { model: unknown }).model)!.pages)).toBe(JSON.stringify(readForm(form)!.pages));
    }
  });

  it('notices changes made in Excel', () => {
    const { zip } = buildBundle(kitchenSink());
    const files = unzipSync(unzipSync(zip)['forms/app/child_check_up_care_test.xlsx']);
    const sheet = 'xl/worksheets/sheet1.xml';
    files[sheet] = new TextEncoder().encode(strFromU8(files[sheet]).replace('For how many days?', 'Days?'));
    expect(readBuilderFile(zipSync(files))).toMatchObject({ status: 'ok', editedElsewhere: true });
  });

  it('refuses other files', () => {
    expect(readBuilderFile(new Uint8Array([1, 2, 3])).status).toBe('unreadable');
    expect(readBuilderFile(zipSync({ 'a.txt': new Uint8Array([1]) })).status).toBe('not-ours');
    expect(readForm({ schema: 1, pages: 'x' })).toBeNull();
  });
});

describe('preview logic', () => {
  it('ignores answers to questions that are hidden again', () => {
    const form = kitchenSink();
    const yes = visibleItems(form, { fever: 'fever:yes', days: '10' }).visible;
    expect(yes.has('days') && yes.has('refer')).toBe(true);
    const no = visibleItems(form, { fever: 'fever:no', days: '10' }).visible;
    expect(no.has('days') || no.has('refer')).toBe(false);
  });

  it('checks limits and required answers', () => {
    const days = kitchenSink().pages[0].questions[1];
    expect(answerProblem(days, '99', 'fr', ['en', 'fr'])).toBe('Veuillez saisir un nombre de 1 à 30.');
    expect(answerProblem(days, '', 'en', ['en'])).not.toBe('');
    expect(answerProblem(days, '5', 'en', ['en'])).toBe('');
  });
});

describe('checks', () => {
  it('passes the examples and catches unfinished forms', () => {
    TEMPLATES.forEach(t => expect(checkForm(t.create())).toEqual([]));
    expect(checkForm(newForm()).map(i => i.target)).toEqual(['about', 'questions']);
  });

  it('catches a rule that depends on a later question', () => {
    const form = kitchenSink();
    form.pages[0].questions.reverse();
    expect(checkForm(form).some(i => i.level === 'error' && i.message.includes('comes later'))).toBe(true);
  });

  it('drops rules when their question is deleted', () => {
    const form = kitchenSink();
    form.pages[0].questions.shift();
    expect(pruneRules(form).pages[0].questions[0].condition).toBeUndefined();
  });

  it('keeps rules working in a copied form', () => {
    const form = lockNames(kitchenSink());
    form.pages[2].condition = when('days', 'gte', '3');
    const copy = copyForm(form);
    expect(copy.formId).toBeUndefined();
    expect(checkForm(copy).filter(i => i.level === 'error')).toEqual([]);
  });
});
