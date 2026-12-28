import { readForm, type FormDef } from './model.ts';

const PREFIX = 'cht-form-builder:';

export const loadForms = (): FormDef[] => {
  const forms: FormDef[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)!;
      if (key.startsWith(PREFIX)) {
        try {
          const form = readForm(JSON.parse(localStorage.getItem(key)!));
          if (form) {
            forms.push(form);
          }
        } catch { /* Skip one damaged entry rather than losing the whole list. */ }
      }
    }
  } catch { /* Storage can be blocked entirely, for example in private windows. */ }
  return forms.sort((a, b) => b.updatedAt - a.updatedAt);
};

/** Returns false if the browser refused to save. */
export const saveForm = (form: FormDef): boolean => {
  try {
    localStorage.setItem(PREFIX + form.id, JSON.stringify(form));
    return true;
  } catch {
    return false;
  }
};

export const deleteForm = (id: string) => {
  try {
    localStorage.removeItem(PREFIX + id);
  } catch { /* Nothing was saved. */ }
};
