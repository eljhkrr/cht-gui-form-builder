import type { Question, Text } from './model.ts';

export const LANGUAGES: Record<string, string> = {
  en: 'English', fr: 'French', sw: 'Swahili', es: 'Spanish', pt: 'Portuguese', ne: 'Nepali', hi: 'Hindi',
  id: 'Indonesian', ar: 'Arabic', am: 'Amharic', ha: 'Hausa', lg: 'Luganda', rw: 'Kinyarwanda',
  so: 'Somali', bm: 'Bambara', ht: 'Haitian Creole', tl: 'Tagalog', bn: 'Bengali',
};
export const languageName = (code: string) => LANGUAGES[code] ?? code;

interface Phrases {
  yes: string; no: string; review: string;
  atLeast: string; atMost: string; between: string;
  notFuture: string; notPast: string; phone: string;
}

const PHRASES: Record<string, Phrases> = {
  en: {
    yes: 'Yes', no: 'No', review: 'Check your answers',
    atLeast: 'Please enter {min} or more.', atMost: 'Please enter {max} or less.',
    between: 'Please enter a number from {min} to {max}.',
    notFuture: 'The date cannot be in the future.', notPast: 'The date cannot be in the past.',
    phone: 'Please enter a valid phone number.',
  },
  fr: {
    yes: 'Oui', no: 'Non', review: 'Vérifiez vos réponses',
    atLeast: 'Veuillez saisir {min} ou plus.', atMost: 'Veuillez saisir {max} ou moins.',
    between: 'Veuillez saisir un nombre de {min} à {max}.',
    notFuture: 'La date ne peut pas être dans le futur.', notPast: 'La date ne peut pas être dans le passé.',
    phone: 'Veuillez saisir un numéro de téléphone valide.',
  },
  es: {
    yes: 'Sí', no: 'No', review: 'Revise sus respuestas',
    atLeast: 'Ingrese {min} o más.', atMost: 'Ingrese {max} o menos.',
    between: 'Ingrese un número de {min} a {max}.',
    notFuture: 'La fecha no puede ser futura.', notPast: 'La fecha no puede ser pasada.',
    phone: 'Ingrese un número de teléfono válido.',
  },
  pt: {
    yes: 'Sim', no: 'Não', review: 'Verifique as suas respostas',
    atLeast: 'Introduza {min} ou mais.', atMost: 'Introduza {max} ou menos.',
    between: 'Introduza um número de {min} a {max}.',
    notFuture: 'A data não pode ser no futuro.', notPast: 'A data não pode ser no passado.',
    phone: 'Introduza um número de telefone válido.',
  },
  sw: {
    yes: 'Ndiyo', no: 'Hapana', review: 'Hakiki majibu yako',
    atLeast: 'Tafadhali weka {min} au zaidi.', atMost: 'Tafadhali weka {max} au chini.',
    between: 'Tafadhali weka nambari kati ya {min} na {max}.',
    notFuture: 'Tarehe haiwezi kuwa ya baadaye.', notPast: 'Tarehe haiwezi kuwa ya zamani.',
    phone: 'Tafadhali weka nambari sahihi ya simu.',
  },
};

/** Languages with built-in wording. Others start from English and can be edited. */
export const hasPhrases = (language: string) => language in PHRASES;
export const phrase = (key: keyof Phrases, language: string) => (PHRASES[language] ?? PHRASES.en)[key];

const forLanguages = (key: keyof Phrases, languages: string[]): Text =>
  Object.fromEntries(languages.filter(hasPhrases).map(l => [l, phrase(key, l)]));

export const yesNoLabels = (languages: string[]): [Text, Text] => {
  const labels: [Text, Text] = [forLanguages('yes', languages), forLanguages('no', languages)];
  labels[0][languages[0]] ??= PHRASES.en.yes;
  labels[1][languages[0]] ??= PHRASES.en.no;
  return labels;
};

/** The message shown when an answer breaks the question's limits, unless the author wrote their own. */
export const defaultError = (question: Question, language: string): string => {
  const fill = (key: keyof Phrases) => phrase(key, language)
    .replace('{min}', String(question.min)).replace('{max}', String(question.max));
  if (question.type === 'phone') {
    return fill('phone');
  }
  if (question.type === 'date') {
    return question.dateLimit === 'past' ? fill('notFuture') : question.dateLimit === 'future' ? fill('notPast') : '';
  }
  if (question.min !== undefined && question.max !== undefined) {
    return fill('between');
  }
  return question.min !== undefined ? fill('atLeast') : question.max !== undefined ? fill('atMost') : '';
};
