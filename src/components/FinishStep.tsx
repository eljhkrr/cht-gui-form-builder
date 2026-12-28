import { useState } from 'react';
import type { Issue } from '../lib/check.ts';
import { buildBundle } from '../lib/export.ts';
import type { FormDef } from '../lib/model.ts';
import { assignNames } from '../lib/names.ts';

export const FinishStep = ({ form, update, issues, otherForms, onFix }: {
  form: FormDef; update: (form: FormDef) => void; issues: Issue[]; otherForms: FormDef[]; onFix: (target: string) => void;
}) => {
  const [downloaded, setDownloaded] = useState<string | null>(null);
  const { formId } = assignNames(form);
  const clash = otherForms.some(f => assignNames(f).formId === formId);
  const all: Issue[] = [...issues, ...(clash ? [{
    level: 'warning' as const,
    target: 'about',
    message: 'Another of your forms has the same Form ID. In CHT, one would replace the other. Rename this form or change its ID.',
  }] : [])];
  const errors = all.filter(i => i.level === 'error');
  const warnings = all.filter(i => i.level === 'warning');

  const download = () => {
    const bundle = buildBundle(form);
    update(bundle.form);
    const url = URL.createObjectURL(new Blob([bundle.zip as BlobPart], { type: 'application/zip' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = bundle.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setDownloaded(bundle.fileName);
  };

  const list = (items: Issue[]) => (
    <ul className="issues">
      {items.map(i => (
        <li key={i.target + i.message}>
          <span>{i.message}</span>
          <button type="button" className="button quiet small" onClick={() => onFix(i.target)}>
            {i.level === 'error' ? 'Fix this' : 'Take a look'}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      {errors.length > 0 && (
        <section className="card problem">
          <h2>{errors.length === 1 ? 'One thing to fix first' : `${errors.length} things to fix first`}</h2>
          {list(errors)}
        </section>
      )}
      {warnings.length > 0 && (
        <section className="card caution">
          <h2>Worth checking</h2>
          {list(warnings)}
        </section>
      )}
      <section className="card">
        <h2>{errors.length ? 'Download' : 'Your form is ready to download'}</h2>
        <p>You will get one zip file with everything CHT needs, and instructions for installing it.</p>
        <button type="button" className="button big" disabled={errors.length > 0} onClick={download}>Download form</button>
        {errors.length > 0 && <p className="help">You can download once the problems above are fixed.</p>}
        {downloaded && !errors.length && (
          <div className="done" role="status">
            <b>{downloaded} is in your downloads folder.</b>
            <ol>
              <li>Send it to the person who manages your CHT project.</li>
              <li>They follow HOW-TO-INSTALL.txt inside the zip.</li>
              <li>Test the form on a practice server before health workers use it.</li>
            </ol>
            <p>Keep the zip. You can open it here again to make changes.</p>
          </div>
        )}
      </section>
    </>
  );
};
