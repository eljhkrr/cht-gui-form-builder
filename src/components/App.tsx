import { useCallback, useEffect, useRef, useState } from 'react';
import { copyForm, newForm, newId, readForm, type FormDef } from '../lib/model.ts';
import { deleteForm, loadForms, saveForm } from '../lib/store.ts';
import { readBuilderFile } from '../lib/xlsx.ts';
import { Editor } from './Editor.tsx';
import { Home } from './Home.tsx';
import { Dialog, Icon, type DialogState } from './ui.tsx';

export interface Toast { message: string; undo?: () => void }

export const App = () => {
  const [forms, setForms] = useState(loadForms);
  const [form, setForm] = useState<FormDef | null>(null);
  const [saved, setSaved] = useState(true);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const pending = useRef<FormDef | null>(null);

  const flush = useCallback(() => {
    if (pending.current) {
      setSaved(saveForm(pending.current));
      pending.current = null;
    }
  }, []);

  const update = useCallback((next: FormDef) => {
    const stamped = { ...next, updatedAt: Date.now() };
    pending.current = stamped;
    setForm(stamped);
  }, []);

  useEffect(() => {
    const timer = setTimeout(flush, 300);
    return () => clearTimeout(timer);
  }, [form, flush]);

  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [flush]);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 8000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const open = (next: FormDef) => {
    update(next);
    window.scrollTo(0, 0);
  };

  const openFile = async (file: File) => {
    const result = readBuilderFile(new Uint8Array(await file.arrayBuffer()));
    const opened = result.status === 'ok' ? readForm(result.model) : null;
    if (result.status !== 'ok' || !opened) {
      setDialog({
        title: 'This file cannot be opened here',
        body: result.status === 'not-ours'
          ? 'It was not made with this form builder. You can only open forms that were downloaded from here.'
          : 'The file seems to be damaged, or it is not a form. Choose the .zip or .xlsx file you downloaded from here.',
        actions: [],
      });
      return;
    }
    const proceed = () => {
      if (forms.some(f => f.id === opened.id)) {
        setDialog({
          title: 'You already have this form',
          body: 'Replace the one saved in this browser with the file, or keep both?',
          actions: [
            { label: 'Keep both', run: () => open({ ...opened, id: newId() }) },
            { label: 'Replace', run: () => open(opened) },
          ],
        });
      } else {
        open(opened);
      }
    };
    if (result.editedElsewhere) {
      setDialog({
        title: 'This file was changed in Excel',
        body: 'Changes made in Excel cannot be read here. If you continue, you will see the form as it was before them.',
        actions: [{ label: 'Open the earlier form', run: () => setTimeout(proceed) }],
      });
    } else {
      proceed();
    }
  };

  const closeEditor = () => {
    flush();
    setForm(null);
    setToast(null);
    // Keep the open form in the list even if the browser refused to store it.
    setForms(current => {
      const stored = loadForms();
      return form && !stored.some(f => f.id === form.id)
        ? [form, ...current.filter(f => f.id !== form.id)]
        : stored;
    });
    window.scrollTo(0, 0);
  };

  return (
    <>
      {form
        ? <Editor
          key={form.id} form={form} update={update} saved={saved} onClose={closeEditor} setToast={setToast}
          otherForms={forms.filter(f => f.id !== form.id)}
        />
        : <Home
          forms={forms}
          onCreate={create => open(create ? create() : newForm())}
          onOpen={open}
          onOpenFile={openFile}
          onCopy={f => open(copyForm(f))}
          onDelete={f => setDialog({
            title: 'Delete this form?',
            body: 'It will be removed from this browser. This cannot be undone. Files you downloaded are not affected.',
            actions: [{
              label: 'Delete form', danger: true, run: () => {
                deleteForm(f.id);
                setForms(forms.filter(x => x.id !== f.id));
              },
            }],
          })}
        />}
      <Dialog state={dialog} onClose={() => setDialog(null)} />
      <div className="toast-area" role="status">
        {toast && (
          <div className="toast">
            {toast.message}
            {toast.undo && <button type="button" onClick={() => { toast.undo!(); setToast(null); }}>Undo</button>}
            <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" /></button>
          </div>
        )}
      </div>
    </>
  );
};
