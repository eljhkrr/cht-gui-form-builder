import { useEffect, useId, useRef, type ReactNode } from 'react';
import { languageName } from '../lib/i18n.ts';
import type { QuestionType, Text } from '../lib/model.ts';

const PATHS: Record<string, string> = {
  yes_no: 'M3 12l4 4 6-8M15 9l6 6M21 9l-6 6',
  select_one: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  select_multiple: 'M4 4h16v16H4zM8 12l3 3 5-6',
  integer: 'M9 4L7 20M17 4l-2 16M4 9h17M3 15h17',
  decimal: 'M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z',
  date: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  text: 'M5 6h14M12 6v13',
  long_text: 'M4 6h16M4 11h16M4 16h10',
  phone: 'M7 3h10v18H7zM11 18h2',
  photo: 'M3 7h4l2-3h6l2 3h4v13H3zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  note: 'M4 5h16v11H11l-4 4v-4H4z',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  drag: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  add: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 6l-6 6 6 6',
};

export const Icon = ({ name }: { name: QuestionType | 'up' | 'down' | 'copy' | 'delete' | 'drag' | 'add' | 'close' | 'back' }) => (
  <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

export const IconButton = ({ icon, label, ...rest }: {
  icon: Parameters<typeof Icon>[0]['name']; label: string; onClick: () => void; disabled?: boolean;
}) => (
  <button type="button" className="icon-button" aria-label={label} title={label} {...rest}><Icon name={icon} /></button>
);

/** A labelled text box for text that may exist in several languages. */
export const TextField = ({ label, value, onChange, language, languages, placeholder, multiline, autoFocus, help, tools }: {
  label: ReactNode; value: Text; onChange: (text: Text) => void; language: string; languages: string[];
  placeholder?: string; multiline?: boolean; autoFocus?: boolean; help?: string; tools?: ReactNode;
}) => {
  const id = useId();
  const original = language !== languages[0] ? value[languages[0]] : undefined;
  const props = {
    id,
    value: value[language] ?? '',
    placeholder: original || placeholder,
    lang: language,
    dir: 'auto' as const,
    autoFocus,
    onChange: (e: { target: { value: string } }) => onChange({ ...value, [language]: e.target.value }),
  };
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>
          {label}{languages.length > 1 && <span className="lang-tag">{languageName(language)}</span>}
        </label>
        {tools}
      </div>
      {multiline ? <textarea rows={2} {...props} /> : <input type="text" {...props} />}
      {original && <p className="help">{languageName(languages[0])}: {original}</p>}
      {help && <p className="help">{help}</p>}
    </div>
  );
};

export const NumberField = ({ label, value, onChange, whole }: {
  label: string; value?: number; onChange: (n?: number) => void; whole?: boolean;
}) => {
  const id = useId();
  return (
    <div className="field narrow">
      <label htmlFor={id}>{label}</label>
      <input
        id={id} type="number" step={whole ? 1 : 'any'} value={value ?? ''} placeholder="No limit"
        onChange={e => {
          const n = e.target.valueAsNumber;
          onChange(Number.isFinite(n) ? (whole ? Math.trunc(n) : n) : undefined);
        }}
      />
    </div>
  );
};

export const Choices = <T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; title: string; help?: string }[]; onChange: (value: T) => void;
}) => {
  const name = useId();
  return (
    <fieldset className="choices">
      <legend>{label}</legend>
      <div>
        {options.map(o => (
          <label key={o.value} className={o.value === value ? 'choice chosen' : 'choice'}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span><b>{o.title}</b>{o.help && <small>{o.help}</small>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};

export const Switch = ({ label, help, checked, onChange }: {
  label: string; help?: string; checked: boolean; onChange: (checked: boolean) => void;
}) => (
  <label className="switch">
    <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} />
    <span className="track" aria-hidden="true" />
    <span>{label}{help && <small>{help}</small>}</span>
  </label>
);

export interface DialogState {
  title: string;
  body: string;
  actions: { label: string; danger?: boolean; run: () => void }[];
}

export const Dialog = ({ state, onClose }: { state: DialogState | null; onClose: () => void }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (state) {
      ref.current?.showModal();
    } else {
      ref.current?.close();
    }
  }, [state]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title">
      {state && <>
        <h2 id="dialog-title">{state.title}</h2>
        <p>{state.body}</p>
        <div className="row end">
          <button type="button" className="button quiet" onClick={onClose}>
            {state.actions.length ? 'Cancel' : 'Close'}
          </button>
          {state.actions.map(a => (
            <button
              key={a.label} type="button" className={a.danger ? 'button danger' : 'button'}
              onClick={() => { onClose(); a.run(); }}
            >{a.label}</button>
          ))}
        </div>
      </>}
    </dialog>
  );
};
