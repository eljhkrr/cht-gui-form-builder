import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useEffect, useRef } from 'react';
import { defaultError } from '../lib/i18n.ts';
import { constraintToXPath } from '../lib/logic.ts';
import {
  hasOptions, isNumber, newId, textIn, typeTitle, type FormDef, type Option, type Question,
} from '../lib/model.ts';
import { ConditionEditor, describeCondition } from './ConditionEditor.tsx';
import { Choices, Icon, IconButton, NumberField, Switch, TextField } from './ui.tsx';

const Options = ({ question, onChange, language, languages }: {
  question: Question; onChange: (options: Option[]) => void; language: string; languages: string[];
}) => {
  const list = useRef<HTMLOListElement>(null);
  const focusLast = useRef(false);
  const { options } = question;
  useEffect(() => {
    if (focusLast.current) {
      focusLast.current = false;
      list.current?.querySelector<HTMLInputElement>(':scope > li:last-child input')?.focus();
    }
  }, [options.length]);
  const add = () => {
    focusLast.current = true;
    onChange([...options, { id: newId(), label: {} }]);
  };
  const move = (from: number, to: number) => {
    const next = [...options];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  const fixed = question.type === 'yes_no';
  return (
    <fieldset className="options">
      <legend>Answers</legend>
      <ol ref={list}>
        {options.map((o, i) => (
          <li key={o.id}>
            <input
              type="text" aria-label={`Answer ${i + 1}`} dir="auto" lang={language} value={o.label[language] ?? ''}
              placeholder={language !== languages[0] && o.label[languages[0]] || `Answer ${i + 1}`}
              onChange={e => onChange(options.map(x => x.id === o.id
                ? { ...x, label: { ...x.label, [language]: e.target.value } }
                : x))}
              onKeyDown={e => {
                if (e.key === 'Enter' && !fixed && i === options.length - 1) {
                  e.preventDefault();
                  add();
                }
              }}
            />
            {!fixed && <>
              <IconButton icon="up" label={`Move answer ${i + 1} up`} disabled={i === 0} onClick={() => move(i, i - 1)} />
              <IconButton
                icon="down" label={`Move answer ${i + 1} down`} disabled={i === options.length - 1}
                onClick={() => move(i, i + 1)}
              />
              <IconButton
                icon="close" label={`Remove answer ${i + 1}`} disabled={options.length < 2}
                onClick={() => onChange(options.filter(x => x.id !== o.id))}
              />
            </>}
          </li>
        ))}
      </ol>
      {!fixed && <button type="button" className="button quiet small" onClick={add}>Add an answer</button>}
    </fieldset>
  );
};

export const QuestionCard = ({
  form, question: q, number, language, open, onOpen, onChange, onMove, canMoveUp, canMoveDown, onCopy, onDelete,
}: {
  form: FormDef; question: Question; number: number; language: string; open: boolean; onOpen: (open: boolean) => void;
  onChange: (question: Question) => void; onMove: (by: -1 | 1) => void; canMoveUp: boolean; canMoveDown: boolean;
  onCopy: () => void; onDelete: () => void;
}) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: q.id });
  const card = useRef<HTMLLIElement>(null);
  const { languages } = form;
  const set = (change: Partial<Question>) => onChange({ ...q, ...change });
  const label = textIn(q.label, language, languages);
  const thing = q.type === 'note' ? 'message' : 'question';
  const insertable = form.subject.kind === 'none' ? [] : [
    { token: '[name]', title: form.subject.kind === 'person' ? 'Insert the person’s name' : 'Insert the place’s name' },
    ...(form.subject.kind === 'person' ? [{ token: '[age]', title: 'Insert age' }] : []),
  ];

  useEffect(() => {
    if (open) {
      card.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [open]);

  return (
    <li
      ref={node => { setNodeRef(node); card.current = node; }}
      className={`question${open ? ' open' : ''}${isDragging ? ' dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <div className="question-head">
        <button
          type="button" className="drag" ref={setActivatorNodeRef} {...attributes} {...listeners}
          aria-label={`Drag to move ${label || thing}`}
        ><Icon name="drag" /></button>
        <button type="button" className="question-title" aria-expanded={open} onClick={() => onOpen(!open)}>
          <Icon name={q.type} />
          <span>
            <b className={label ? '' : 'missing'}>
              {number > 0 && `${number}. `}{label || `Write your ${thing}`}
            </b>
            <small>
              {typeTitle(q.type)}{q.type !== 'note' && !q.required && ', can be skipped'}
              {q.condition && `. Only if ${describeCondition(q.condition, form, language)}`}
            </small>
          </span>
        </button>
        <div className="question-tools">
          <IconButton icon="up" label="Move up" disabled={!canMoveUp} onClick={() => onMove(-1)} />
          <IconButton icon="down" label="Move down" disabled={!canMoveDown} onClick={() => onMove(1)} />
          <IconButton icon="copy" label="Copy" onClick={onCopy} />
          <IconButton icon="delete" label="Delete" onClick={onDelete} />
        </div>
      </div>
      {open && (
        <div className="question-body">
          <TextField
            label={q.type === 'note' ? 'Message' : 'Question'} multiline value={q.label} autoFocus={!label}
            language={language} languages={languages} onChange={text => set({ label: text })}
            placeholder={q.type === 'note' ? 'What should the health worker know or do?' : 'What do you want to ask?'}
            tools={insertable.map(({ token, title }) => (
              <button
                key={token} type="button" className="link"
                onClick={() => {
                  const text = q.label[language] ?? '';
                  set({ label: { ...q.label, [language]: `${text}${text && !text.endsWith(' ') ? ' ' : ''}${token}` } });
                }}
              >{title}</button>
            ))}
          />
          {hasOptions(q.type) && (
            <Options question={q} language={language} languages={languages} onChange={options => set({ options })} />
          )}
          {q.type !== 'note' && (
            <Switch label="Must be answered" checked={q.required} onChange={required => set({ required })} />
          )}
          {isNumber(q.type) && (
            <div className="row wrap">
              <NumberField label="Lowest allowed" whole={q.type === 'integer'} value={q.min} onChange={min => set({ min })} />
              <NumberField label="Highest allowed" whole={q.type === 'integer'} value={q.max} onChange={max => set({ max })} />
            </div>
          )}
          {q.type === 'date' && (
            <Choices
              label="Which dates are allowed?" value={q.dateLimit ?? 'any'}
              onChange={v => set({ dateLimit: v === 'any' ? undefined : v })}
              options={[
                { value: 'any', title: 'Any date' }, { value: 'past', title: 'Today or earlier' },
                { value: 'future', title: 'Today or later' },
              ]}
            />
          )}
          <ConditionEditor
            form={form} targetId={q.id} thing={thing} condition={q.condition} language={language}
            onChange={condition => set({ condition })}
          />
          <details>
            <summary>More options</summary>
            <TextField
              label="Extra help under the text" value={q.hint} language={language} languages={languages}
              onChange={hint => set({ hint })}
            />
            {constraintToXPath(q) && (
              <TextField
                label="Message when the answer is not allowed" value={q.errorText} language={language}
                languages={languages} placeholder={defaultError(q, language)} onChange={errorText => set({ errorText })}
              />
            )}
          </details>
        </div>
      )}
    </li>
  );
};
