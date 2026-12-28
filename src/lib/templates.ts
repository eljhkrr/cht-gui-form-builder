import { yesNoLabels } from './i18n.ts';
import { newForm, newId, newPage, newQuestion, type FormDef, type Question, type QuestionType } from './model.ts';

const en = (text: string) => ({ en: text });

const ask = (type: QuestionType, label: string, extra: Partial<Question> = {}, options?: string[]): Question => ({
  ...newQuestion(type, yesNoLabels(['en'])),
  label: en(label),
  ...(options && { options: options.map(o => ({ id: newId(), label: en(o) })) }),
  ...extra,
});

const when = (question: Question, option: number) => ({
  match: 'all' as const,
  rules: [{ id: newId(), questionId: question.id, op: 'is' as const, value: question.options[option].id }],
});

const followUp = (): FormDef => {
  const home = ask('yes_no', 'Did you find [name] at home?');
  const feeling = ask('select_one', 'How is [name] feeling today?', { condition: when(home, 0) },
    ['Better', 'The same', 'Worse']);
  const reason = ask('text', 'Why was [name] not at home?', { condition: when(home, 1), required: false });
  const advice = ask('note', 'Refer [name] to the health facility today.', { condition: when(feeling, 2) });
  const again = ask('yes_no', 'Is another visit needed?');
  const nextDate = ask('date', 'When will you visit again?', { dateLimit: 'future', condition: when(again, 0) });
  return {
    ...newForm(),
    title: en('Follow-up visit'),
    pages: [
      { ...newPage(), title: en('Visit'), questions: [home, feeling, reason, advice] },
      { ...newPage(), title: en('Next steps'), questions: [again, nextDate, ask('long_text', 'Anything else to note?')] },
    ],
  };
};

const household = (): FormDef => {
  const water = ask('select_one', 'Where does the household get drinking water?', {},
    ['Piped water', 'Borehole or well', 'River or lake', 'Other']);
  const other = ask('text', 'Describe the water source', { condition: when(water, 3) });
  return {
    ...newForm(),
    title: en('Household visit'),
    subject: { ...newForm().subject, kind: 'place' },
    pages: [
      { ...newPage(), title: en('Household'), questions: [
        ask('integer', 'How many people live here?', { min: 1, max: 50 }),
        ask('integer', 'How many are children under 5?', { min: 0, max: 30 }),
      ] },
      { ...newPage(), title: en('Water and hygiene'), questions: [
        water, other,
        ask('select_multiple', 'What did you see at the home?', { required: false },
          ['Handwashing place with soap', 'Clean toilet', 'Mosquito nets']),
      ] },
    ],
  };
};

const activity = (): FormDef => ({
  ...newForm(),
  title: en('Community activity'),
  subject: { ...newForm().subject, kind: 'none' },
  pages: [{ ...newPage(), title: en('Activity'), questions: [
    ask('date', 'When did the activity take place?', { dateLimit: 'past' }),
    ask('text', 'What was the topic?'),
    ask('integer', 'How many people came?', { min: 0, max: 2000 }),
    ask('photo', 'Add a photo'),
  ] }],
});

export const TEMPLATES: { title: string; help: string; create: () => FormDef }[] = [
  { title: 'Follow-up visit', help: 'Check on one person and plan the next visit', create: followUp },
  { title: 'Household visit', help: 'Ask about a home and the people in it', create: household },
  { title: 'Community activity', help: 'Report on a meeting or event', create: activity },
];
