export interface LexiconMatch {
  code: string;
  label: string;
  isCoSymptom: boolean;
  matchedPhrase: string;
  negated: boolean;
}

export interface RedFlagScanResult {
  symptoms: LexiconMatch[];
  activeSymptoms: LexiconMatch[];
  allNegated: boolean;
  heaterInClosedRoom: boolean;
  missedMeds: boolean;
  ambiguous: boolean;
}

const RED_FLAG_PATTERNS: {
  code: string;
  label: string;
  isCoSymptom: boolean;
  phrases: string[];
}[] = [
  {
    code: 'CHEST_PAIN',
    label: 'Chest pain or tightness',
    isCoSymptom: false,
    phrases: [
      'chest pain', 'chest tightness', 'heavy chest',
      'सीने में दर्द', 'सीने में जकड़न', 'छाती में दर्द',
      'seene mein dard', 'sine me dard', 'chhati mein dard', 'chest mein dard'
    ]
  },
  {
    code: 'BREATHLESSNESS',
    label: 'Shortness of breath',
    isCoSymptom: false,
    phrases: [
      'breathless', 'short of breath', 'cant breathe', "can't breathe", 'wheezing', 'asthma',
      'सांस फूल', 'सांस नहीं आ', 'दम घुट',
      'saans phool', 'sans phool', 'saans nahi aa', 'saans ki dikkat', 'saans ka problem', 'dam ghut'
    ]
  },
  {
    code: 'COUGH',
    label: 'Cough',
    isCoSymptom: false,
    phrases: ['cough', 'coughing', 'खांसी', 'khansi', 'khaansi']
  },
  {
    code: 'DIZZINESS',
    label: 'Dizziness or lightheadedness',
    isCoSymptom: true,
    phrases: [
      'dizzy', 'dizziness', 'lightheaded', 'spinning',
      'चक्कर',
      'chakkar', 'sir ghoom'
    ]
  },
  {
    code: 'HEADACHE',
    label: 'Headache',
    isCoSymptom: true,
    phrases: [
      'headache', 'head hurts',
      'सिर दर्द', 'सर दर्द',
      'sar dard', 'sir dard'
    ]
  },
  {
    code: 'NAUSEA',
    label: 'Nausea or vomiting',
    isCoSymptom: true,
    phrases: [
      'nausea', 'vomiting', 'feel sick',
      'जी मचल', 'उल्टी',
      'ji machal', 'jee machal', 'ulti'
    ]
  },
  {
    code: 'CONFUSION_DROWSINESS',
    label: 'Confusion or unusual drowsiness',
    isCoSymptom: true,
    phrases: [
      'confused', 'very drowsy', 'unusually sleepy', 'slurred',
      'समझ नहीं आ रहा', 'बहुत नींद',
      'samajh nahi aa raha', 'bahut neend', 'chakkar aur neend'
    ]
  }
];

const DIRECT_CO_HEATER_PHRASES = [
  'closed room heater', 'heater in closed room', 'coal heater', 'angithi',
  'अंगीठी', 'बंद कमरे में हीटर', 'कोयला',
  'band kamre mein heater', 'band kamre me heater', 'angithi jalai'
];

const HEATER_WORDS = ['heater', 'gas heater', 'sigri', 'bukhari', 'हीटर', 'सिगड़ी'];
const CLOSED_WORDS = ['closed room', 'band kamr', 'band room', 'no window', 'khidki band', 'बंद कमर', 'खिड़की बंद'];
const VENTILATED_WORDS = ['window open', 'khidki khuli', 'ventilated', 'खिड़की खुली'];

const MISSED_MEDS_PHRASES = [
  'missed med', 'forgot med', 'missed medicine', 'forgot medicine',
  "didn't take medicine", 'did not take medicine',
  'dawai nahi', 'dava nahi', 'dawa nahi', 'goli nahi',
  'दवाई नहीं', 'दवा नहीं', 'गोली नहीं'
];

const AMBIGUOUS_OR_DOWNPLAY_PHRASES = [
  'thoda', 'halka', 'kuch nahi', 'shayad', 'maybe', 'pata nahi', 'mild', 'little bit',
  'थोड़ा', 'हल्का', 'कुछ नहीं', 'शायद', 'पता नहीं'
];

const BUILTIN_NEGATIONS = ['nahi', 'nahin', 'not', "can't", 'cant', 'नहीं'];
const ASCII_NEG_REGEX = /\b(no|not|without|nahi|nahin|nhi|none)\b/;
const HINDI_NEG_REGEX = /(?:^|[\s,.!?])(नहीं|बिना)(?:$|[\s,.!?])/;

function hasLocalNegation(text: string, matchIndex: number, matchLen: number, phrase: string): boolean {
  const lowerPhrase = phrase.toLowerCase();
  if (BUILTIN_NEGATIONS.some((n) => lowerPhrase.includes(n))) {
    return false;
  }

  const before = text.slice(Math.max(0, matchIndex - 14), matchIndex);
  const after = text.slice(matchIndex + matchLen, matchIndex + matchLen + 18);
  return (
    ASCII_NEG_REGEX.test(before) ||
    HINDI_NEG_REGEX.test(before) ||
    ASCII_NEG_REGEX.test(after) ||
    HINDI_NEG_REGEX.test(after)
  );
}

export function scanRedFlags(rawText: string): RedFlagScanResult {
  const normalized = rawText.toLowerCase().trim();
  const symptoms: LexiconMatch[] = [];

  for (const entry of RED_FLAG_PATTERNS) {
    for (const phrase of entry.phrases) {
      const lowerPhrase = phrase.toLowerCase();
      const idx = normalized.indexOf(lowerPhrase);
      if (idx !== -1) {
        symptoms.push({
          code: entry.code,
          label: entry.label,
          isCoSymptom: entry.isCoSymptom,
          matchedPhrase: phrase,
          negated: hasLocalNegation(normalized, idx, lowerPhrase.length, phrase)
        });
        break;
      }
    }
  }

  const activeSymptoms = symptoms.filter((s) => !s.negated);
  const allNegated = symptoms.length > 0 && activeSymptoms.length === 0;

  const directHeaterHit = DIRECT_CO_HEATER_PHRASES.some((p) => normalized.includes(p.toLowerCase()));
  const comboHeaterHit =
    HEATER_WORDS.some((w) => normalized.includes(w)) &&
    CLOSED_WORDS.some((w) => normalized.includes(w)) &&
    !VENTILATED_WORDS.some((w) => normalized.includes(w));

  const heaterInClosedRoom = directHeaterHit || comboHeaterHit;
  const missedMeds = MISSED_MEDS_PHRASES.some((p) => normalized.includes(p.toLowerCase()));
  const ambiguous = AMBIGUOUS_OR_DOWNPLAY_PHRASES.some((p) => normalized.includes(p.toLowerCase()));

  return {
    symptoms,
    activeSymptoms,
    allNegated,
    heaterInClosedRoom,
    missedMeds,
    ambiguous
  };
}