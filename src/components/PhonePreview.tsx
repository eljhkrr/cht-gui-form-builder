import { useEffect, useId, useState } from 'react';
import { phrase } from '../lib/i18n.ts';
import { answerProblem, isAnswered, visibleItems, type Answers } from '../lib/logic.ts';
import { hasOptions, isNumber, textIn, type FormDef, type Question, type Text } from '../lib/model.ts';

const Answer = ({ q, id, answer, setAnswer, label }: {
  q: Question; id: string; answer: Answers[string]; setAnswer: (a: Answers[string]) => void; label: (t: Text) => string;
}) => {
  if (hasOptions(q.type)) {
    const many = q.type === 'select_multiple';
    const chosen = Array.isArray(answer) ? answer : [];
    return (
      <div className={q.type === 'yes_no' ? 'p-options side' : 'p-options'} role={many ? 'group' : 'radiogroup'} aria-labelledby={`${id}l`}>
        {q.options.map(o => (
          <label key={o.id}>
            <input
              type={many ? 'checkbox' : 'radio'} name={id} checked={many ? chosen.includes(o.id) : answer === o.id}
              onChange={e => setAnswer(many
                ? e.target.checked ? [...chosen, o.id] : chosen.filter(x => x !== o.id)
                : o.id)}
            />{label(o.label) || '…'}
          </label>
        ))}
      </div>
    );
  }
  const props = {
    id, value: typeof answer === 'string' ? answer : '',
    onChange: (e: { target: { value: string } }) => setAnswer(e.target.value),
  };
  if (q.type === 'long_text') {
    return <textarea rows={3} {...props} />;
  }
  if (q.type === 'photo') {
    return <button type="button" id={id} className="p-photo" onClick={() => setAnswer(answer ? '' : 'photo')}>
      {answer ? 'Photo added. Tap to remove' : 'Tap to take a photo'}
    </button>;
  }
  return <input type={isNumber(q.type) ? 'number' : q.type === 'date' ? 'date' : q.type === 'phone' ? 'tel' : 'text'} step="any" {...props} />;
};

/** A working copy of the form, so authors can try it as a health worker would. */
export const PhonePreview = ({ form, language, focus }: { form: FormDef; language: string; focus: string | null }) => {
  const uid = useId();
  const [answers, setAnswers] = useState<Answers>({});
  const [at, setAt] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [sent, setSent] = useState(false);

  const { visible, active } = visibleItems(form, answers);
  const pages = form.pages.filter(p => visible.has(p.id) && p.questions.some(q => visible.has(q.id)));
  const stops = [...pages.map(p => p.id), ...(form.summary && pages.length ? ['summary'] : [])];
  const index = Math.max(0, stops.indexOf(at ?? ''));
  const page = pages.find(p => p.id === stops[index]);
  const last = index >= stops.length - 1;

  const focusPage = form.pages.find(p => p.id === focus || p.questions.some(q => q.id === focus))?.id;
  useEffect(() => {
    if (focusPage) {
      setAt(focusPage);
      setChecked(false);
      setSent(false);
    }
  }, [focusPage]);

  const { kind, ageMin, ageMax, ageUnit } = form.subject;
  const sampleAge = Math.floor((ageUnit === 'months' ? 1 / 12 : 1) * (ageMin ?? Math.min(30, ageMax ?? 30)));
  const label = (text: Text) => textIn(text, language, form.languages)
    .replace(/\[name\]/gi, kind === 'person' ? 'Amina' : kind === 'place' ? 'Amina’s home' : '')
    .replace(/\[age\]/gi, kind === 'person' ? String(sampleAge) : '');
  const answerText = (q: Question) => {
    const a = active[q.id];
    return q.options.length
      ? q.options.filter(o => Array.isArray(a) ? a.includes(o.id) : a === o.id).map(o => label(o.label)).join(', ')
      : String(a);
  };

  const shown = page?.questions.filter(q => visible.has(q.id)) ?? [];
  const problems = new Map(shown.map(q => [q.id, answerProblem(q, active[q.id], language, form.languages)]));
  const next = () => {
    if ([...problems.values()].some(Boolean)) {
      setChecked(true);
      return;
    }
    setChecked(false);
    if (last) {
      setSent(true);
    } else {
      setAt(stops[index + 1]);
    }
  };
  const restart = () => {
    setAnswers({});
    setAt(null);
    setChecked(false);
    setSent(false);
  };

  return (
    <aside className="preview" aria-label="Preview">
      <div className="row between">
        <h2>Try it</h2>
        <button type="button" className="link" onClick={restart}>Start again</button>
      </div>
      <div className="phone" lang={language}>
        <div className="p-bar">{label(form.title) || 'New form'}</div>
        <div className="p-body">
          {sent
            ? <div className="p-empty"><b>Form sent</b>In CHT, this would now be saved as a report.</div>
            : !stops.length
              ? <div className="p-empty">Your questions will appear here as you add them.</div>
              : <>
                <div className="p-progress"><span style={{ width: `${(index + 1) / stops.length * 100}%` }} /></div>
                {page && label(page.title) && <h3>{label(page.title)}</h3>}
                {shown.map(q => {
                  const id = `${uid}${q.id}`;
                  const problem = checked && problems.get(q.id);
                  if (q.type === 'note') {
                    return <div className="p-note" key={q.id}>{label(q.label) || '…'}{label(q.hint) && <small>{label(q.hint)}</small>}</div>;
                  }
                  return (
                    <div className={problem ? 'p-question bad' : 'p-question'} key={q.id}>
                      <label id={`${id}l`} htmlFor={hasOptions(q.type) ? undefined : id}>
                        {label(q.label) || '…'}{q.required && <i aria-label="required"> *</i>}
                      </label>
                      {label(q.hint) && <small>{label(q.hint)}</small>}
                      <Answer q={q} id={id} label={label} answer={answers[q.id]} setAnswer={a => setAnswers({ ...answers, [q.id]: a })} />
                      {problem && <p role="alert">{problem}</p>}
                    </div>
                  );
                })}
                {!page && <>
                  <h3>{phrase('review', language)}</h3>
                  <dl>
                    {pages.flatMap(p => p.questions)
                      .filter(q => q.type !== 'photo' && visible.has(q.id) && isAnswered(active[q.id]))
                      .map(q => <div key={q.id}><dt>{label(q.label)}</dt><dd>{answerText(q)}</dd></div>)}
                  </dl>
                </>}
              </>}
        </div>
        {!sent && stops.length > 0 && (
          <div className="p-foot">
            <button type="button" disabled={index === 0} onClick={() => { setAt(stops[index - 1]); setChecked(false); }}>Back</button>
            <button type="button" className="p-next" onClick={next}>{last ? 'Submit' : 'Next'}</button>
          </div>
        )}
      </div>
      <p className="help">The look may differ slightly in CHT.</p>
    </aside>
  );
};
