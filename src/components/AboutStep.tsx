import { useId } from 'react';
import { LANGUAGES, languageName } from '../lib/i18n.ts';
import type { FormDef, Subject, Text } from '../lib/model.ts';
import { assignNames, slug } from '../lib/names.ts';
import { Choices, IconButton, NumberField, Switch, TextField } from './ui.tsx';

const PLACES = [
  { value: 'clinic', title: 'Household', help: 'A family or home' },
  { value: 'health_center', title: 'Health worker area', help: 'The area one health worker covers' },
  { value: 'district_hospital', title: 'Health facility', help: 'A clinic or hospital' },
];

export const AboutStep = ({ form, update, language }: {
  form: FormDef; update: (form: FormDef) => void; language: string;
}) => {
  const { subject, languages } = form;
  const id = useId();
  const setSubject = (change: Partial<Subject>) => update({ ...form, subject: { ...subject, ...change } });
  const known = PLACES.some(p => p.value === subject.placeType);

  return (
    <>
      <section className="card">
        <TextField
          label="What is the form called?" value={form.title} language={language} languages={languages}
          placeholder="For example: Newborn visit" autoFocus={!form.title[languages[0]]}
          onChange={title => update({ ...form, title })}
        />
      </section>

      <section className="card">
        <Choices
          label="Who or what is it about?" value={subject.kind} onChange={kind => setSubject({ kind })}
          options={[
            { value: 'person', title: 'A person', help: 'Opened from someone’s profile' },
            { value: 'place', title: 'A place', help: 'Opened from a household or facility' },
            { value: 'none', title: 'Something else', help: 'Opened from the Reports page' },
          ]}
        />
        {subject.kind === 'person' && <>
          <Choices
            label="Who should it be offered for?" value={subject.sex} onChange={sex => setSubject({ sex })}
            options={[
              { value: 'any', title: 'Everyone' }, { value: 'female', title: 'Women and girls' },
              { value: 'male', title: 'Men and boys' },
            ]}
          />
          <fieldset>
            <legend>What ages?</legend>
            <div className="row wrap">
              <NumberField label="From" whole value={subject.ageMin} onChange={ageMin => setSubject({ ageMin })} />
              <NumberField label="Up to and including" whole value={subject.ageMax} onChange={ageMax => setSubject({ ageMax })} />
              <div className="field narrow">
                <label htmlFor={`${id}unit`}>Counted in</label>
                <select
                  id={`${id}unit`} value={subject.ageUnit}
                  onChange={e => setSubject({ ageUnit: e.target.value as Subject['ageUnit'] })}
                ><option value="years">Years</option><option value="months">Months</option></select>
              </div>
            </div>
            <p className="help">People whose sex or age was never recorded will still see the form.</p>
          </fieldset>
        </>}
        {subject.kind === 'place' && (
          <Choices
            label="What kind of place?" value={known ? subject.placeType : 'custom'}
            onChange={v => setSubject({ placeType: v === 'custom' ? '' : v })}
            options={[...PLACES, { value: 'custom', title: 'Another kind', help: 'Your project uses its own types' }]}
          />
        )}
        {subject.kind === 'place' && !known && (
          <div className="field">
            <label htmlFor={`${id}place`}>Place type ID</label>
            <input
              id={`${id}place`} type="text" value={subject.placeType} autoCapitalize="off"
              onChange={e => setSubject({ placeType: e.target.value.trim() })}
            />
            <p className="help">Ask the person who manages your CHT project for this.</p>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Languages</h2>
        <ul className="languages">
          {languages.map((l, i) => (
            <li key={l}>
              {languageName(l)}{i === 0 && <small>Main language</small>}
              {i > 0 && (
                <IconButton
                  icon="close" label={`Remove ${languageName(l)}`}
                  onClick={() => update({ ...form, languages: languages.filter(x => x !== l) })}
                />
              )}
            </li>
          ))}
        </ul>
        <div className="row wrap">
          <div className="field narrow">
            <label htmlFor={`${id}add`}>Add a translation</label>
            <select
              id={`${id}add`} value=""
              onChange={e => e.target.value && update({ ...form, languages: [...languages, e.target.value] })}
            >
              <option value="">Choose a language</option>
              {Object.keys(LANGUAGES).filter(l => !languages.includes(l))
                .map(l => <option key={l} value={l}>{languageName(l)}</option>)}
            </select>
          </div>
          <div className="field narrow">
            <label htmlFor={`${id}main`}>Main language</label>
            <select
              id={`${id}main`} value={languages[0]}
              onChange={e => update({
                ...form,
                languages: languages.length === 1
                  ? [e.target.value]
                  : [e.target.value, ...languages.filter(l => l !== e.target.value)],
                ...(languages.length === 1 && renameLanguage(form, languages[0], e.target.value)),
              })}
            >
              {(languages.length === 1 ? Object.keys(LANGUAGES) : languages)
                .map(l => <option key={l} value={l}>{languageName(l)}</option>)}
            </select>
          </div>
        </div>
        {languages.length > 1 && (
          <p className="help">Use “Writing in” at the top of the page to switch language and type the translations.</p>
        )}
      </section>

      <section className="card">
        <Switch
          label="End with a page to check the answers" checked={form.summary}
          help="Shows every answer again before the form is sent"
          onChange={summary => update({ ...form, summary })}
        />
      </section>

      <details className="card">
        <summary>Settings for your CHT administrator</summary>
        <div className="field">
          <label htmlFor={`${id}form`}>Form ID</label>
          <input
            id={`${id}form`} type="text" value={form.formId ?? ''} placeholder={assignNames(form).formId}
            autoCapitalize="off" spellCheck={false}
            onChange={e => update({
              ...form,
              formId: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^[0-9]+/, '') || undefined,
            })}
            onBlur={e => e.target.value && update({ ...form, formId: slug(e.target.value, 60) || undefined })}
          />
          <p className="help">
            Fixed the first time you download. Changing it later makes a separate form in CHT and leaves the old one there.
          </p>
        </div>
        <div className="field">
          <label htmlFor={`${id}icon`}>Icon name</label>
          <input
            id={`${id}icon`} type="text" value={form.icon} placeholder="For example: icon-healthcare" autoCapitalize="off"
            onChange={e => update({ ...form, icon: e.target.value })}
          />
          <p className="help">A name listed in your project’s resources.json file.</p>
        </div>
        {subject.kind === 'person' && (
          <div className="field">
            <label htmlFor={`${id}person`}>Person type ID</label>
            <input
              id={`${id}person`} type="text" value={subject.personType} autoCapitalize="off"
              onChange={e => setSubject({ personType: e.target.value.trim() })}
            />
          </div>
        )}
      </details>
    </>
  );
};

/** With one language, choosing another means "this is what I am writing in", so the text moves along. */
const renameLanguage = (form: FormDef, from: string, to: string): Partial<FormDef> => {
  const move = (text: Text): Text => {
    const { [from]: moved, ...rest } = text;
    return moved === undefined ? text : { ...rest, [to]: rest[to] || moved };
  };
  return {
    title: move(form.title),
    pages: form.pages.map(p => ({
      ...p,
      title: move(p.title),
      questions: p.questions.map(q => ({
        ...q,
        label: move(q.label),
        hint: move(q.hint),
        errorText: move(q.errorText),
        options: q.options.map(o => ({ ...o, label: move(o.label) })),
      })),
    })),
  };
};
