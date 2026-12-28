import { OP_TITLES, opNeedsValue, opsFor } from '../lib/logic.ts';
import {
  hasOptions, newId, questionsBefore, textIn, typeTitle, type Condition, type FormDef, type Rule, type RuleOp,
} from '../lib/model.ts';
import { IconButton } from './ui.tsx';

/** Reads a condition back as a sentence, for collapsed cards. */
export const describeCondition = (condition: Condition, form: FormDef, language: string): string =>
  condition.rules.map(rule => {
    const q = form.pages.flatMap(p => p.questions).find(x => x.id === rule.questionId);
    if (!q) {
      return 'an unfinished rule';
    }
    const option = q.options.find(o => o.id === rule.value);
    const value = opNeedsValue(rule.op)
      ? ` “${option ? textIn(option.label, language, form.languages) : rule.value || '…'}”`
      : '';
    return `“${textIn(q.label, language, form.languages) || typeTitle(q.type)}” ${OP_TITLES[rule.op]}${value}`;
  }).join(condition.match === 'any' ? ' or ' : ' and ');

export const ConditionEditor = ({ form, targetId, thing, condition, onChange, language }: {
  form: FormDef; targetId: string; thing: 'question' | 'message' | 'page'; condition?: Condition;
  onChange: (condition?: Condition) => void; language: string;
}) => {
  const sources = questionsBefore(form, targetId);
  const rules = condition?.rules ?? [];
  const setRules = (next: Rule[]) =>
    onChange(next.length ? { match: condition?.match ?? 'all', rules: next } : undefined);
  const setRule = (id: string, change: Partial<Rule>) =>
    setRules(rules.map(r => r.id === id ? { ...r, ...change } : r));
  const add = () => setRules([...rules, { id: newId(), questionId: '', op: 'answered', value: '' }]);

  if (!rules.length) {
    return sources.length
      ? <button type="button" className="button quiet small" onClick={add}>Show this {thing} only if…</button>
      : <p className="help">To show this {thing} only sometimes, first add an earlier question for it to depend on.</p>;
  }
  return (
    <fieldset className="condition">
      <legend>Show this {thing} only if</legend>
      {rules.length > 1 && (
        <select
          aria-label="How rules combine" value={condition!.match}
          onChange={e => onChange({ ...condition!, match: e.target.value as Condition['match'] })}
        >
          <option value="all">all of these are true</option>
          <option value="any">any of these is true</option>
        </select>
      )}
      {rules.map(rule => {
        const source = sources.find(q => q.id === rule.questionId);
        const misplaced = !!rule.questionId && !source;
        return (
          <div className="rule" key={rule.id}>
            <select
              aria-label="Question" value={source ? rule.questionId : ''}
              onChange={e => {
                const q = sources.find(x => x.id === e.target.value);
                setRule(rule.id, { questionId: e.target.value, op: q ? opsFor(q.type)[0] : 'answered', value: '' });
              }}
            >
              <option value="">{misplaced ? 'That question now comes later' : 'Choose a question'}</option>
              {sources.map(q => (
                <option key={q.id} value={q.id}>{textIn(q.label, language, form.languages) || typeTitle(q.type)}</option>
              ))}
            </select>
            {source && (
              <select
                aria-label="Comparison" value={rule.op}
                onChange={e => {
                  const op = e.target.value as RuleOp;
                  setRule(rule.id, { op, value: opNeedsValue(op) ? rule.value : '' });
                }}
              >
                {opsFor(source.type).map(op => <option key={op} value={op}>{OP_TITLES[op]}</option>)}
              </select>
            )}
            {source && opNeedsValue(rule.op) && (hasOptions(source.type)
              ? (
                <select aria-label="Answer" value={rule.value} onChange={e => setRule(rule.id, { value: e.target.value })}>
                  <option value="">Choose an answer</option>
                  {source.options.map(o => (
                    <option key={o.id} value={o.id}>{textIn(o.label, language, form.languages) || 'Empty answer'}</option>
                  ))}
                </select>
              )
              : (
                <input
                  aria-label="Number" type="number" step="any" value={rule.value}
                  onChange={e => setRule(rule.id, { value: e.target.value })}
                />
              ))}
            <IconButton icon="close" label="Remove rule" onClick={() => setRules(rules.filter(r => r.id !== rule.id))} />
          </div>
        );
      })}
      <button type="button" className="button quiet small" onClick={add}>Add another rule</button>
    </fieldset>
  );
};
