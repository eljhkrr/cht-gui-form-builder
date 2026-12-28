import { useRef } from 'react';
import { allQuestions, textIn, type FormDef } from '../lib/model.ts';
import { TEMPLATES } from '../lib/templates.ts';
import { Icon, IconButton } from './ui.tsx';

export const Home = ({ forms, onCreate, onOpen, onOpenFile, onCopy, onDelete }: {
  forms: FormDef[];
  onCreate: (create?: () => FormDef) => void;
  onOpen: (form: FormDef) => void;
  onOpenFile: (file: File) => void;
  onCopy: (form: FormDef) => void;
  onDelete: (form: FormDef) => void;
}) => {
  const file = useRef<HTMLInputElement>(null);
  return (
    <main className="home">
      <header>
        <h1>CHT Form Builder</h1>
        <p>Make forms for the Community Health Toolkit. No spreadsheets, no code.</p>
      </header>

      <section aria-labelledby="start">
        <h2 id="start">Start a form</h2>
        <div className="starters">
          <button type="button" className="starter blank" onClick={() => onCreate()}>
            <Icon name="add" /><b>Empty form</b><span>Start from nothing</span>
          </button>
          {TEMPLATES.map(t => (
            <button type="button" className="starter" key={t.title} onClick={() => onCreate(t.create)}>
              <b>{t.title}</b><span>{t.help}</span>
            </button>
          ))}
        </div>
        <p className="help">The ready-made forms are examples. Check the questions with your health team before using them.</p>
      </section>

      <section aria-labelledby="mine">
        <div className="row between">
          <h2 id="mine">Your forms</h2>
          <button type="button" className="button quiet" onClick={() => file.current?.click()}>Open a form file</button>
          <input
            ref={file} type="file" accept=".zip,.xlsx" hidden aria-label="Open a form file"
            onChange={e => {
              const chosen = e.target.files?.[0];
              e.target.value = '';
              if (chosen) {
                onOpenFile(chosen);
              }
            }}
          />
        </div>
        {forms.length === 0
          ? <p className="empty">Forms you make will be listed here.</p>
          : <ul className="form-list">
            {forms.map(f => {
              const title = textIn(f.title, f.languages[0], f.languages) || 'Form without a name';
              const count = allQuestions(f).filter(q => q.type !== 'note').length;
              return (
                <li key={f.id}>
                  <button type="button" className="form-open" onClick={() => onOpen(f)}>
                    <b>{title}</b>
                    <span>
                      {count} {count === 1 ? 'question' : 'questions'}, changed {new Date(f.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                  <IconButton icon="copy" label={`Copy ${title}`} onClick={() => onCopy(f)} />
                  <IconButton icon="delete" label={`Delete ${title}`} onClick={() => onDelete(f)} />
                </li>
              );
            })}
          </ul>}
        <p className="help">
          Forms are saved in this browser, on this computer only. Download a form to keep a safe copy or share it.
        </p>
      </section>
    </main>
  );
};
