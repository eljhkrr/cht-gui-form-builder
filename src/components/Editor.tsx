import { useMemo, useState } from 'react';
import { checkForm } from '../lib/check.ts';
import { languageName } from '../lib/i18n.ts';
import { textIn, type FormDef } from '../lib/model.ts';
import { AboutStep } from './AboutStep.tsx';
import type { Toast } from './App.tsx';
import { FinishStep } from './FinishStep.tsx';
import { PhonePreview } from './PhonePreview.tsx';
import { QuestionsStep } from './QuestionsStep.tsx';
import { Icon } from './ui.tsx';

const STEPS = [
  { id: 'about', title: 'About' }, { id: 'questions', title: 'Questions' }, { id: 'finish', title: 'Check and download' },
] as const;
type Step = typeof STEPS[number]['id'];

export const Editor = ({ form, update, saved, onClose, setToast, otherForms }: {
  form: FormDef; update: (form: FormDef) => void; saved: boolean; onClose: () => void;
  setToast: (toast: Toast) => void; otherForms: FormDef[];
}) => {
  const main = form.languages[0];
  const [step, setStep] = useState<Step>(form.title[main] ? 'questions' : 'about');
  const [chosenLanguage, setLanguage] = useState(main);
  const language = form.languages.includes(chosenLanguage) ? chosenLanguage : main;
  const [selected, setSelected] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const issues = useMemo(() => checkForm(form), [form]);
  const go = (next: Step) => {
    setStep(next);
    window.scrollTo(0, 0);
  };
  const index = STEPS.findIndex(s => s.id === step);

  return (
    <div className="editor">
      <header className="bar">
        <button type="button" className="button quiet back" onClick={onClose}><Icon name="back" />Your forms</button>
        <div className="bar-title">
          <strong>{textIn(form.title, language, form.languages) || 'New form'}</strong>
          <span className={saved ? 'saved' : 'saved failed'} role="status">
            {saved ? 'Saved in this browser' : 'Not saved: this browser is blocking storage. Download to keep your work.'}
          </span>
        </div>
        {form.languages.length > 1 && (
          <label className="language-pick">Writing in
            <select value={language} onChange={e => setLanguage(e.target.value)}>
              {form.languages.map(l => <option key={l} value={l}>{languageName(l)}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="button quiet preview-toggle" onClick={() => setShowPreview(!showPreview)}>
          {showPreview ? 'Back to editing' : 'Try the form'}
        </button>
      </header>
      <nav className="steps" aria-label="Steps">
        {STEPS.map((s, i) => (
          <button
            key={s.id} type="button" className={s.id === step ? 'current' : ''}
            aria-current={s.id === step ? 'step' : undefined} onClick={() => go(s.id)}
          ><span className="step-number" aria-hidden="true">{i + 1}</span>{s.title}</button>
        ))}
      </nav>
      <div className={showPreview ? 'workspace previewing' : 'workspace'}>
        <main>
          {step === 'about' && <AboutStep form={form} update={update} language={language} />}
          {step === 'questions' && (
            <QuestionsStep
              form={form} update={update} language={language} selected={selected} setSelected={setSelected}
              setToast={setToast}
            />
          )}
          {step === 'finish' && (
            <FinishStep
              form={form} update={update} issues={issues} otherForms={otherForms}
              onFix={target => {
                if (target === 'about') {
                  go('about');
                } else if (target.startsWith('translate:')) {
                  setLanguage(target.slice('translate:'.length));
                  go('questions');
                } else {
                  setSelected(target);
                  go('questions');
                }
              }}
            />
          )}
          <div className="row between step-buttons">
            {index > 0
              ? <button type="button" className="button quiet" onClick={() => go(STEPS[index - 1].id)}>Back</button>
              : <span />}
            {index < STEPS.length - 1 && (
              <button type="button" className="button" onClick={() => go(STEPS[index + 1].id)}>
                Next: {STEPS[index + 1].title.toLowerCase()}
              </button>
            )}
          </div>
        </main>
        <PhonePreview form={form} language={language} focus={selected} />
      </div>
    </div>
  );
};
