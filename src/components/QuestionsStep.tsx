import {
  closestCorners, DndContext, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useState, type ReactNode } from 'react';
import { yesNoLabels } from '../lib/i18n.ts';
import { pruneRules } from '../lib/logic.ts';
import {
  newId, newPage, newQuestion, QUESTION_TYPES, textIn, type FormDef, type Page, type Question, type QuestionType,
} from '../lib/model.ts';
import type { Toast } from './App.tsx';
import { ConditionEditor } from './ConditionEditor.tsx';
import { QuestionCard } from './QuestionCard.tsx';
import { Icon, IconButton, TextField } from './ui.tsx';

const QuestionList = ({ page, children }: { page: Page; children: ReactNode }) => {
  const { setNodeRef } = useDroppable({ id: page.id });
  return <ol className="questions" ref={setNodeRef}>{children}</ol>;
};

const TypePicker = ({ onPick, onCancel }: { onPick: (type: QuestionType) => void; onCancel: () => void }) => (
  <div className="picker" role="group" aria-label="Kind of question" onKeyDown={e => e.key === 'Escape' && onCancel()}>
    <div className="row between">
      <h3>What kind of answer do you need?</h3>
      <IconButton icon="close" label="Cancel" onClick={onCancel} />
    </div>
    <div className="picker-grid">
      {QUESTION_TYPES.map((t, i) => (
        <button key={t.type} type="button" autoFocus={i === 0} onClick={() => onPick(t.type)}>
          <Icon name={t.type} /><span><b>{t.title}</b><small>{t.help}</small></span>
        </button>
      ))}
    </div>
  </div>
);

export const QuestionsStep = ({ form, update, language, selected, setSelected, setToast }: {
  form: FormDef; update: (form: FormDef) => void; language: string; selected: string | null;
  setSelected: (id: string | null) => void; setToast: (toast: Toast) => void;
}) => {
  const [picking, setPicking] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const { pages } = form;
  const setPages = (next: Page[]) => update({ ...form, pages: next });
  const setPage = (id: string, change: Partial<Page>) =>
    setPages(pages.map(p => p.id === id ? { ...p, ...change } : p));
  const setQuestions = (id: string, change: (questions: Question[]) => Question[]) =>
    setPages(pages.map(p => p.id === id ? { ...p, questions: change(p.questions) } : p));

  const add = (pageId: string, type: QuestionType) => {
    const question = newQuestion(type, yesNoLabels(form.languages));
    setQuestions(pageId, qs => [...qs, question]);
    setPicking(null);
    setSelected(question.id);
  };

  const copy = (pageId: string, q: Question) => {
    const ids = new Map(q.options.map(o => [o.id, newId()]));
    const { name: _name, ...rest } = structuredClone(q);
    const twin: Question = { ...rest, id: newId(), options: rest.options.map(o => ({ ...o, id: ids.get(o.id)! })) };
    setQuestions(pageId, qs => qs.flatMap(x => x.id === q.id ? [x, twin] : [x]));
    setSelected(twin.id);
  };

  /** Deletes with an undo, and removes rules that relied on what was deleted. */
  const remove = (next: Page[], message: string) => {
    const before = form;
    update(pruneRules({ ...form, pages: next }));
    setToast({ message, undo: () => update(before) });
  };

  const place = (questionId: string, pageId: string, index: number) => {
    const question = pages.flatMap(p => p.questions).find(q => q.id === questionId)!;
    setPages(pages.map(p => {
      const questions = p.questions.filter(q => q.id !== questionId);
      if (p.id === pageId) {
        questions.splice(index, 0, question);
      }
      return { ...p, questions };
    }));
  };

  /** One step up or down, carrying on into the page before or after. */
  const nudge = (pageIndex: number, index: number, by: -1 | 1) => {
    const { questions } = pages[pageIndex];
    const inside = index + by >= 0 && index + by < questions.length;
    const target = inside ? pages[pageIndex] : pages[pageIndex + by];
    place(questions[index].id, target.id, inside ? index + by : by > 0 ? 0 : target.questions.length);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) {
      return;
    }
    const target = pages.find(p => p.id === over.id || p.questions.some(q => q.id === over.id))!;
    const overIndex = target.questions.findIndex(q => q.id === over.id);
    place(String(active.id), target.id, overIndex < 0 ? target.questions.length : overIndex);
  };

  const movePage = (index: number, by: -1 | 1) => {
    const next = [...pages];
    next.splice(index + by, 0, ...next.splice(index, 1));
    setPages(next);
  };

  let number = 0;
  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={onDragEnd}>
      {pages.map((page, pageIndex) => (
        <section className="page" key={page.id} aria-label={`Page ${pageIndex + 1}`}>
          <div className="page-head">
            <h2>Page {pageIndex + 1}</h2>
            {pages.length > 1 && (
              <div className="question-tools">
                <IconButton icon="up" label={`Move page ${pageIndex + 1} up`} disabled={pageIndex === 0} onClick={() => movePage(pageIndex, -1)} />
                <IconButton
                  icon="down" label={`Move page ${pageIndex + 1} down`} disabled={pageIndex === pages.length - 1}
                  onClick={() => movePage(pageIndex, 1)}
                />
                <IconButton
                  icon="delete" label={`Delete page ${pageIndex + 1}`}
                  onClick={() => remove(pages.filter(p => p.id !== page.id), page.questions.length
                    ? 'Page and its questions deleted' : 'Page deleted')}
                />
              </div>
            )}
          </div>
          <TextField
            label="Page heading (you can leave this empty)" value={page.title} language={language}
            languages={form.languages} onChange={title => setPage(page.id, { title })}
          />
          {pageIndex > 0 && (
            <ConditionEditor
              form={form} targetId={page.id} thing="page" condition={page.condition} language={language}
              onChange={condition => setPage(page.id, { condition })}
            />
          )}
          <SortableContext items={page.questions.map(q => q.id)} strategy={verticalListSortingStrategy}>
            <QuestionList page={page}>
              {page.questions.map((q, i) => (
                <QuestionCard
                  key={q.id} form={form} question={q} language={language}
                  number={q.type === 'note' ? 0 : ++number}
                  open={selected === q.id}
                  onOpen={open => setSelected(open ? q.id : null)}
                  onChange={next => {
                    const changed = {
                      ...form,
                      pages: pages.map(p => p.id === page.id
                        ? { ...p, questions: p.questions.map(x => x.id === q.id ? next : x) } : p),
                    };
                    update(next.options.length < q.options.length ? pruneRules(changed) : changed);
                  }}
                  canMoveUp={i > 0 || pageIndex > 0}
                  canMoveDown={i < page.questions.length - 1 || pageIndex < pages.length - 1}
                  onMove={by => nudge(pageIndex, i, by)}
                  onCopy={() => copy(page.id, q)}
                  onDelete={() => remove(
                    pages.map(p => ({ ...p, questions: p.questions.filter(x => x.id !== q.id) })),
                    `Deleted “${textIn(q.label, language, form.languages) || 'question'}”`,
                  )}
                />
              ))}
            </QuestionList>
          </SortableContext>
          {picking === page.id
            ? <TypePicker onPick={type => add(page.id, type)} onCancel={() => setPicking(null)} />
            : (
              <button type="button" className="add-question" onClick={() => setPicking(page.id)}>
                <Icon name="add" />Add a question
              </button>
            )}
        </section>
      ))}
      <button
        type="button" className="button quiet"
        onClick={() => setPages([...pages, newPage()])}
      >Add another page</button>
    </DndContext>
  );
};
