import { yesNoLabels } from '../src/lib/i18n.ts';
import {
  newForm, newPage, newQuestion, type Condition, type FormDef, type Question, type QuestionType, type RuleOp,
} from '../src/lib/model.ts';

let n = 0;
const both = (en: string, fr = '') => ({ en, ...(fr && { fr }) });
export const ask = (type: QuestionType, id: string, label: string, extra: Partial<Question> = {}, options?: string[]) => ({
  ...newQuestion(type, yesNoLabels(['en', 'fr'])),
  id,
  label: both(label),
  ...(options && { options: options.map(o => ({ id: `${id}:${o}`, label: both(o, `${o} (fr)`) })) }),
  ...extra,
}) as Question;
export const when = (questionId: string, op: RuleOp, value = ''): Condition =>
  ({ match: 'all', rules: [{ id: `rule${n++}`, questionId, op, value }] });

/** Every question type, two languages, and labels chosen to cause trouble. */
export const kitchenSink = (): FormDef => {
  const form = newForm('en');
  const yes = ask('yes_no', 'fever', 'Does [name] have a fever?');
  yes.options[0].id = 'fever:yes';
  yes.options[1].id = 'fever:no';
  yes.label.fr = '[name] a-t-il de la fièvre ?';
  return {
    ...form,
    title: both('Child check-up & "care" <test>', 'Bilan de l’enfant'),
    languages: ['en', 'fr'],
    subject: { ...form.subject, sex: 'female', ageMin: 0, ageMax: 60 },
    pages: [
      { ...newPage(), id: 'p1', title: both('Health', 'Santé'), questions: [
        yes,
        ask('integer', 'days', 'For how many days?', { min: 1, max: 30, condition: when('fever', 'is', 'fever:yes') }),
        ask('note', 'refer', 'Refer [name], aged [age], now!', { condition: when('days', 'gt', '7') }),
        ask('select_multiple', 'signs', 'Any danger signs?', { required: false }, ['Fast breathing', 'Cough', "Can't drink"]),
        ask('select_one', 'sex', 'Sex', { required: false }, ['Boy', 'Girl']),
      ] },
      { ...newPage(), id: 'p2', condition: when('signs', 'includes', 'signs:Cough'), questions: [
        ask('decimal', 'temp', 'Temperature ${bad} & <b>', { min: 30.5, max: 45 }),
        ask('date', 'since', 'Since when?', { dateLimit: 'past' }),
        ask('phone', 'phone', 'Phone number', { required: false }),
        ask('photo', 'photo', 'Photo'),
      ] },
      { ...newPage(), id: 'p3', title: both('End'), questions: [
        ask('text', 'who', 'जानकारी कसले दियो?'),
        ask('long_text', 'more', 'Name'),
      ] },
    ],
  };
};
