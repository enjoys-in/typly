// Central enums + tunables. No magic strings/numbers anywhere else in the app.

// Values are Tesseract language codes, so OCR can pass them straight through.
export enum Lang {
  En = 'eng',
  Hi = 'hin',
  Mr = 'mar',
  Bn = 'ben',
  Ta = 'tam',
  Gu = 'guj',
}

/** Guards a language read back from storage. */
export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (Object.values(Lang) as string[]).includes(value);
}

// Writing system a language uses. Input methods, legacy fonts and punctuation
// cleanup are script-level concerns, not language-level ones.
export enum Script {
  Latin = 'latin',
  Devanagari = 'devanagari',
  Bengali = 'bengali',
  Tamil = 'tamil',
  Gujarati = 'gujarati',
}

export enum SourceType {
  Image = 'image',
  Pdf = 'pdf',
  Docx = 'docx',
  Text = 'text',
}

export enum ErrorCategory {
  MissingChar = 'missing_char',
  ExtraChar = 'extra_char',
  WrongChar = 'wrong_char',
  WrongWord = 'wrong_word',
  MissingWord = 'missing_word',
  ExtraWord = 'extra_word',
  Capitalization = 'capitalization',
  Punctuation = 'punctuation',
  /** Two neighbouring letters swapped: `teh` for `the`. */
  Transposition = 'transposition',
  /** A space missing (`thecat`) or stray (`ca t`). */
  Spacing = 'spacing',
}

/**
 * How a run is graded. Typing tests are scored in words per minute; data-entry
 * recruitment (DEST, DEO) is officially scored in *key depressions per hour*,
 * which counts every keystroke — corrections included — rather than words.
 */
export enum ScoringMode {
  Wpm = 'wpm',
  Kdph = 'kdph',
}

/**
 * *How* a mistake was made, as opposed to what was wrong with it
 * (`ErrorCategory`). Each kind implies a different fix — a transposition is a
 * rhythm problem, a shift error is a finger-coordination one — so the coach can
 * be specific instead of saying "practice more".
 */
export enum MistakeKind {
  /** Two adjacent characters swapped: "teh" for "the". */
  Transposition = 'transposition',
  /** A character typed twice: "thhe". */
  Doubling = 'doubling',
  /** A character left out: "th". */
  Omission = 'omission',
  /** A character replaced by another: "tge". */
  Substitution = 'substitution',
  /** Right letter, wrong case — Shift held, missed, or stuck. */
  Shift = 'shift',
  /** A space or line break in the wrong place, or missing. */
  Spacing = 'spacing',
  /** Anything the rules above cannot explain. */
  Other = 'other',
}

/** Every kind, in the order the report lists them. */
export const MISTAKE_KINDS: readonly MistakeKind[] = [
  MistakeKind.Transposition,
  MistakeKind.Doubling,
  MistakeKind.Omission,
  MistakeKind.Substitution,
  MistakeKind.Shift,
  MistakeKind.Spacing,
  MistakeKind.Other,
];

/**
 * How hard a passage is to type, as a band over the computed score. Bands
 * rather than a bare number, because "hard for you" is the useful reading.
 */
export enum PassageBand {
  VeryEasy = 'veryEasy',
  Easy = 'easy',
  Moderate = 'moderate',
  Hard = 'hard',
  VeryHard = 'veryHard',
}

export const PASSAGE_BANDS: readonly PassageBand[] = [
  PassageBand.VeryEasy,
  PassageBand.Easy,
  PassageBand.Moderate,
  PassageBand.Hard,
  PassageBand.VeryHard,
];

export enum ExamBoard {
  SscChsl = 'ssc_chsl',
  SscCgl = 'ssc_cgl',
  SscSteno = 'ssc_steno',
  SscStenoC = 'ssc_steno_c',
  SscDeoDest = 'ssc_deo_dest',
  DeoGradeA = 'deo_grade_a',
  SscMts = 'ssc_mts',
  RrbNtpc = 'rrb_ntpc',
  BankClerk = 'bank_clerk',
  Cpct = 'cpct',
  SupremeCourt = 'supreme_court',
  HighCourt = 'high_court',
  DistrictCourt = 'district_court',
  LdcUdc = 'ldc_udc',
  Upsssc = 'upsssc',
  Custom = 'custom',
}

/** Guards a board read back from storage, which may predate a rename. */
export function isExamBoard(value: unknown): value is ExamBoard {
  return typeof value === 'string' && (Object.values(ExamBoard) as string[]).includes(value);
}

export enum TestStatus {
  Passed = 'passed',
  Failed = 'failed',
}

export enum TimingMode {
  Countdown = 'countdown',
  Stopwatch = 'stopwatch',
}

export enum Difficulty {
  Easy = 'easy',
  Normal = 'normal',
  Hard = 'hard',
}

export enum PracticeKind {
  Words = 'words',
  Bigrams = 'bigrams',
  Alternating = 'alternating',
  SameFinger = 'same_finger',
  LongWords = 'long_words',
  Mixed = 'mixed',
  Capitals = 'capitals',
  Numbers = 'numbers',
  Symbols = 'symbols',
  Punctuation = 'punctuation',
  HomeRow = 'home_row',
  TopRow = 'top_row',
  BottomRow = 'bottom_row',
  AllRows = 'all_rows',
  Numpad = 'numpad',
  Shortcuts = 'shortcuts',
  Sentences = 'sentences',
  DataEntry = 'data_entry',
  /**
   * Devanagari only, and the reason a Hindi ladder cannot be the English one
   * translated. A matra is a mark that only exists on a consonant, a half
   * letter fuses two together, and the conjuncts are taught as characters in
   * their own right — none of the three has a QWERTY equivalent to inherit a
   * drill from. `drillsFor` keeps them off an English keyboard's page.
   */
  Vowels = 'vowels',
  Matras = 'matras',
  HalfLetters = 'half_letters',
  Conjuncts = 'conjuncts',
}

/**
 * Drills that only make sense in one script.
 *
 * Devanagari has no letter case, so `Capitals` is not a Hindi exercise; the
 * four Devanagari kinds have nothing to do on a Roman keyboard. Everything not
 * listed here is script-agnostic — a row of keys, a run of words, a page of
 * sentences — and generates material in whichever script is being typed.
 */
const ROMAN_ONLY: readonly PracticeKind[] = [PracticeKind.Capitals];
const DEVANAGARI_ONLY: readonly PracticeKind[] = [
  PracticeKind.Vowels,
  PracticeKind.Matras,
  PracticeKind.HalfLetters,
  PracticeKind.Conjuncts,
];

/** The drill kinds worth offering for a script, in the order given. */
export function drillsFor(kinds: readonly PracticeKind[], script: Script): PracticeKind[] {
  const hide = script === Script.Devanagari ? ROMAN_ONLY : DEVANAGARI_ONLY;
  return kinds.filter((kind) => !hide.includes(kind));
}

/**
 * Which trainer drill a run came out of, so a finished drill can offer the next
 * one of the same kind instead of dropping the typist back on the setup screen.
 * The three map to the trainer's own sections: the review queue, the error
 * heatmap, and the timing panel.
 */
export enum DrillKind {
  Review = 'review',
  Errors = 'errors',
  Speed = 'speed',
}

export enum ExamMode {
  Standard = 'standard',
  Blind = 'blind',
  ErrorFree = 'error_free',
  Accuracy = 'accuracy',
  Speed = 'speed',
  /** Nothing advances until the current word is right — the fix-later cure. */
  Strict = 'strict',
}

/**
 * How the exam screen is dressed. `Modern` is Typly's own layout; `ExamClient`
 * imitates the government test software — candidate header, passage above a
 * plain input, the countdown where it really sits — so the mock feels like the
 * exam rather than like a nice app.
 */
export enum ExamSkin {
  Modern = 'modern',
  ExamClient = 'exam_client',
}

export enum InputMethod {
  Qwerty = 'qwerty',
  Phonetic = 'phonetic',
  InScript = 'inscript',
  Remington = 'remington',
}

export enum HindiFont {
  System = 'system',
  Mangal = 'mangal',
  KrutiDev = 'krutidev',
  Custom = 'custom',
}

export enum ErrorPenalty {
  None = 'none',
  PerError = 'per_error',
  PerWord = 'per_word',
}

// Grammar engine choice — Mode 1 runs on-device, Mode 2 uses the AI provider.
export enum GrammarMode {
  Off = 'off',
  Offline = 'offline',
  Ai = 'ai',
}

// Which spell checker flags misspelled words in the passage (separate from typing accuracy).
export enum SpellEngine {
  Off = 'off',
  Builtin = 'builtin',
  SymSpell = 'symspell',
}

// Tunables — imported everywhere, never re-typed inline.
export const CHARS_PER_WORD = 5;

// --- Key depressions per hour (DEST / DEO) --------------------------------
// The official measure for data-entry recruitment: every key depression counts,
// corrections included, over an hour. 8,000 KDPH is the DEST bar; 15,000 is
// Data Entry Operator Grade 'A'.
export const KDPH_DEST = 8_000;
export const KDPH_DEO_GRADE_A = 15_000;
/** Minutes in an hour — the unit conversion KDPH is defined in. */
export const MINUTES_PER_HOUR = 60;

// --- Dictation (Stenographer skill test) ----------------------------------
/**
 * Words per minute a browser speech voice reads at when its rate is left at 1.
 * Measured across the common system voices; the dictation clock corrects for
 * any drift by pacing the gaps between chunks, so this only has to be close.
 */
export const TTS_BASE_WPM = 150;
/** Rate bounds the Web Speech API accepts, narrowed to what stays intelligible. */
export const TTS_RATE_MIN = 0.4;
export const TTS_RATE_MAX = 2.5;
/** Words per chunk the dictation reads before pausing to re-sync its pace. */
export const DICTATION_CHUNK_WORDS = 12;
/**
 * Words offered in one dictation practice session.
 *
 * The same reasoning as the review batch: a queue nobody can finish is a queue
 * nobody starts, and a word drill you can clear in three minutes is one that
 * gets done on a day nobody wants to sit a full mock.
 */
export const DICTATION_DRILL_WORDS = 12;
/** Batch sizes the drill accepts, so a hand-edited setting cannot ask for 900. */
export const DICTATION_DRILL_WORDS_MIN = 4;
export const DICTATION_DRILL_WORDS_MAX = 40;

/**
 * How a drill word is put in front of you.
 *
 * Both views show the word — the drill is against the clock, not against your
 * memory of a voice. What differs is how much of the batch you can see: one
 * word alone is a flash card, the whole batch on one line is the exam, where
 * the next word is already in the corner of your eye while you finish this one.
 */
export enum DictationView {
  Word = 'word',
  Line = 'line',
}

/** Guards a view read back from storage. */
export function isDictationView(value: unknown): value is DictationView {
  return typeof value === 'string' && (Object.values(DictationView) as string[]).includes(value);
}

/**
 * Seconds one word gets before it is marked.
 *
 * Three is the default because it is roughly what a 40 WPM candidate has per
 * word in a real passage — enough to type a word you know cold, not enough to
 * assemble one you are guessing at, which is exactly the line this drill exists
 * to find.
 */
export const DICTATION_LIMIT_SEC = 3;
export const DICTATION_LIMIT_SEC_MIN = 1;
export const DICTATION_LIMIT_SEC_MAX = 30;

/**
 * How long a finished paper run waits for its optional analysis.
 *
 * Long enough for the grammar linter to load its WASM and read a full
 * transcript on a slow machine; short enough that nobody watching a stopped
 * clock concludes the app has died. Whatever has not answered by then is
 * reported as unavailable and the result goes up without it.
 */
export const PAPER_ANALYSIS_TIMEOUT_MS = 8_000;

/**
 * How long submitting waits on the app's own storage.
 *
 * Clearing the checkpoint and saving the row are the only two awaits every run
 * passes through, and IndexedDB can stall indefinitely rather than fail — a
 * second window holding the database through a version change is enough to do
 * it. Neither is what the candidate is waiting for, so both are bounded: the
 * result is already computed in memory and belongs on screen either way.
 */
export const SUBMIT_STORAGE_TIMEOUT_MS = 3_000;

// --- Breaks (RSI) ----------------------------------------------------------
/** 20-20-20: every 20 minutes, look 20 feet away for 20 seconds. */
export const BREAK_EYE_MINUTES = 20;
export const BREAK_EYE_REST_SEC = 20;
/** Wrist and posture prompt, offset from the eye break so they don't collide. */
export const BREAK_POSTURE_MINUTES = 30;

// --- Motivation nudge ------------------------------------------------------
// How far below a board's speed floor a run landed, as a share of it. The tiers
// exist so the copy can match the miss: someone two words short is having a
// different day from someone at half the required speed, and one line of
// encouragement cannot serve both without patronising one of them.
/** At or above this share of the cut-off, the miss was a near thing. */
export const PACE_NEAR_SHARE = 0.9;
/** Below this share, it was not close. */
export const PACE_ADRIFT_SHARE = 0.7;
/**
 * How long a fetched batch of quotes is kept.
 *
 * A day, to match how the source publishes them — and because the batch is
 * fetched once and read from many times, which is what keeps a results screen
 * off the network entirely on all but the first slow run of the day.
 */
export const QUOTES_TTL_SEC = 24 * 60 * 60;

// --- Adaptive / endless runs ----------------------------------------------
/** Consecutive passages below the cut-off that end an endless run. */
export const ENDLESS_FAIL_STREAK = 3;
/** Difficulty step an endless run takes when the target is held (or missed). */
export const ENDLESS_STEP = 1;

// --- Challenge files -------------------------------------------------------
export const CHALLENGE_EXT = '.typly';
export const CHALLENGE_VERSION = 1;
// Passage/input text scale bounds for the in-exam zoom control.
export const EXAM_ZOOM_MIN = 0.75;
export const EXAM_ZOOM_MAX = 2;
export const EXAM_ZOOM_DEFAULT = 1;

/**
 * How much of the working column the typing field gets, as a fraction of the
 * height it shares with the passage above it.
 *
 * A *share* rather than a pixel height on purpose. The column also holds the
 * on-screen keyboard, the pacer and the progress strip, all of which come and
 * go, and a stored pixel height would either overflow the column or leave a gap
 * every time one of them appeared. A ratio cannot: whatever is left over after
 * the fixed furniture is split between the passage and the field in this
 * proportion, on any window size.
 */
export const EXAM_INPUT_SHARE_MIN = 0.12;
export const EXAM_INPUT_SHARE_MAX = 0.8;
export const EXAM_INPUT_SHARE_DEFAULT = 0.24;
/** One nudge of the splitter from the keyboard. */
export const EXAM_INPUT_SHARE_STEP = 0.04;

// Mock exam: cap on the reading window offered before the clock starts. The
// default is 0 — a plain test must never gain a wait the user did not ask for.
export const MAX_READING_SEC = 600;
// The count-in before the clock starts: long enough to place eight fingers on
// the home row, short enough that nobody sits through it waiting. Three is what
// every starter's whistle counts, and a fourth second only reads as a delay.
export const COUNT_IN_SEC = 3;
// How often an in-progress attempt is checkpointed so a reload can resume it.
export const SNAPSHOT_SAVE_MS = 5_000;
// Recent tests scanned when aggregating keystroke timing (whole-history would
// mean parsing every stored run).
export const KEYSTROKE_SCAN_TESTS = 20;

// A Custom run is named by the user — it is the one profile with no board to
// name it. Long enough for "UP Police Computer Operator Typing Test", short
// enough to sit on a certificate line and in a history column.
export const CUSTOM_EXAM_NAME_MAX = 64;
/**
 * Continuous mode: how far ahead of the caret the next paragraph is joined on.
 *
 * The join has to happen before the typist can see the end coming, or the run
 * stalls for the length of a state update at exactly the moment rhythm matters.
 * A fast typist covers roughly 6 characters a second, so this is a good twenty
 * seconds of runway.
 */
export const CONTINUOUS_LOOKAHEAD_CHARS = 120;
/** Days of practice history the per-day chart plots. */
export const PRACTICE_DAYS = 14;

// The tray/hotkey drill: short enough that starting one is never a decision.
export const QUICK_DRILL_SECONDS = 60;
export const WARNING_SECONDS = 60; // T-1 min warning
export const IDLE_SECONDS = 20; // no-typing gap that triggers an idle notification
export const SERIES_ADVANCE_SECONDS = 4; // countdown before auto-starting the next test in a series
export const DEFAULT_DURATIONS_MIN = [5, 10, 15, 30] as const;
export const GUEST_MAX_DURATION_MIN = 30; // guest cap
export const MAX_DURATION_MIN = 180; // absolute cap for signed-in users

// Keys used with Repository.getSetting / setSetting — never a bare string.
export const SETTING_KEY = {
  CompletedLessons: 'completedLessons',
  CustomLessons: 'customLessons',
  NotifiedBadges: 'notifiedBadges',
  ExamSnapshot: 'exam:snapshot',
  /** Where you left off in every split document, as one JSON map. */
  LibraryProgress: 'library:progress',
  SampleSeeded: 'sample:seeded',
  SampleDocId: 'sample:documentId',
  ReminderFired: 'reminderLastFired',
  ReminderNudged: 'reminderNudgedFor',
  /** Day the user chose to skip the reminder for, from the tray. */
  ReminderDismissed: 'reminderDismissedFor',
  TourDone: 'tour:done',
  /** Newest release whose changes have been shown, or 'off' to stop asking. */
  ChangelogSeen: 'changelog:seen',
  /** The exam being prepared for: board and date, as JSON. */
  ExamTarget: 'exam:target',
  /** Institute name, logo and signatory for batch certificates, as JSON. */
  InstituteBrand: 'institute:brand',
  /** Bundled passage packs already imported into the library. */
  PacksSeeded: 'packs:seeded',
  /** Newest month whose recap has been shown, as `YYYY-MM`. */
  RecapSeen: 'recap:seen',
  /** Last keyboard health check, as JSON. */
  KeyboardHealth: 'keyboard:health',
  /** The review deck — every weakness card and its schedule, as one JSON map. */
  ReviewDeck: 'review:deck',
  /** Newest test id already graded against the deck, so no run counts twice. */
  ReviewGraded: 'review:gradedTestId',
} as const;

export const LANG_LABEL: Record<Lang, string> = {
  [Lang.En]: 'English',
  [Lang.Hi]: 'Hindi',
  [Lang.Mr]: 'Marathi',
  [Lang.Bn]: 'Bengali',
  [Lang.Ta]: 'Tamil',
  [Lang.Gu]: 'Gujarati',
};

export const LANG_SCRIPT: Record<Lang, Script> = {
  [Lang.En]: Script.Latin,
  [Lang.Hi]: Script.Devanagari,
  [Lang.Mr]: Script.Devanagari,
  [Lang.Bn]: Script.Bengali,
  [Lang.Ta]: Script.Tamil,
  [Lang.Gu]: Script.Gujarati,
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  [Difficulty.Easy]: 'Easy',
  [Difficulty.Normal]: 'Normal',
  [Difficulty.Hard]: 'Hard',
};

/**
 * How demanding a drill is. Shown as a quiet chip on the card rather than used
 * to group them — the list stays one flat set the user can pick from.
 */
export enum DrillDifficulty {
  Easy = 'easy',
  Medium = 'medium',
  Hard = 'hard',
  VeryHard = 'veryHard',
}

/** Ordering weight, easiest first. */
export const DRILL_DIFFICULTY_ORDER: Record<DrillDifficulty, number> = {
  [DrillDifficulty.Easy]: 0,
  [DrillDifficulty.Medium]: 1,
  [DrillDifficulty.Hard]: 2,
  [DrillDifficulty.VeryHard]: 3,
};

export const PRACTICE_DIFFICULTY: Record<PracticeKind, DrillDifficulty> = {
  [PracticeKind.HomeRow]: DrillDifficulty.Easy,
  [PracticeKind.Words]: DrillDifficulty.Easy,
  [PracticeKind.Vowels]: DrillDifficulty.Easy,
  [PracticeKind.Matras]: DrillDifficulty.Medium,
  [PracticeKind.HalfLetters]: DrillDifficulty.Hard,
  [PracticeKind.Conjuncts]: DrillDifficulty.VeryHard,
  [PracticeKind.TopRow]: DrillDifficulty.Medium,
  [PracticeKind.BottomRow]: DrillDifficulty.Medium,
  [PracticeKind.Capitals]: DrillDifficulty.Medium,
  [PracticeKind.Punctuation]: DrillDifficulty.Medium,
  [PracticeKind.Numbers]: DrillDifficulty.Medium,
  [PracticeKind.Sentences]: DrillDifficulty.Medium,
  [PracticeKind.DataEntry]: DrillDifficulty.Hard,
  [PracticeKind.AllRows]: DrillDifficulty.Hard,
  [PracticeKind.Bigrams]: DrillDifficulty.Hard,
  [PracticeKind.Alternating]: DrillDifficulty.Hard,
  [PracticeKind.Numpad]: DrillDifficulty.Hard,
  [PracticeKind.Symbols]: DrillDifficulty.Hard,
  [PracticeKind.LongWords]: DrillDifficulty.Hard,
  [PracticeKind.SameFinger]: DrillDifficulty.VeryHard,
  [PracticeKind.Shortcuts]: DrillDifficulty.VeryHard,
  [PracticeKind.Mixed]: DrillDifficulty.VeryHard,
};

export const PRACTICE_LABEL: Record<PracticeKind, string> = {
  [PracticeKind.Words]: 'Common words',
  [PracticeKind.Bigrams]: 'Tricky letter pairs',
  [PracticeKind.Alternating]: 'Alternating hands',
  [PracticeKind.SameFinger]: 'Same-finger jumps',
  [PracticeKind.LongWords]: 'Long words',
  [PracticeKind.Mixed]: 'Everything at once',
  [PracticeKind.Capitals]: 'Capital letters',
  [PracticeKind.Numbers]: 'Numbers',
  [PracticeKind.TopRow]: 'Top row',
  [PracticeKind.BottomRow]: 'Bottom row',
  [PracticeKind.AllRows]: 'All rows',
  [PracticeKind.Symbols]: 'Special characters',
  [PracticeKind.Punctuation]: 'Punctuation',
  [PracticeKind.HomeRow]: 'Home row',
  [PracticeKind.Numpad]: 'Numpad',
  [PracticeKind.Shortcuts]: 'Keyboard shortcuts',
  [PracticeKind.Sentences]: 'Sentences',
  [PracticeKind.DataEntry]: 'Data entry (tables)',
  [PracticeKind.Vowels]: 'Vowels (स्वर)',
  [PracticeKind.Matras]: 'Matras (मात्राएँ)',
  [PracticeKind.HalfLetters]: 'Half letters (आधे अक्षर)',
  [PracticeKind.Conjuncts]: 'Conjuncts (संयुक्ताक्षर)',
};

export const EXAM_MODE_LABEL: Record<ExamMode, string> = {
  [ExamMode.Standard]: 'Standard',
  [ExamMode.Blind]: 'Blind',
  [ExamMode.ErrorFree]: 'Error-free',
  [ExamMode.Accuracy]: 'Accuracy',
  [ExamMode.Speed]: 'Speed',
  [ExamMode.Strict]: 'Strict',
};

export const EXAM_SKIN_LABEL: Record<ExamSkin, string> = {
  [ExamSkin.Modern]: 'Typly',
  [ExamSkin.ExamClient]: 'Exam software',
};

export const SCORING_MODE_LABEL: Record<ScoringMode, string> = {
  [ScoringMode.Wpm]: 'Words per minute',
  [ScoringMode.Kdph]: 'Key depressions per hour',
};

export const INPUT_METHOD_LABEL: Record<InputMethod, string> = {
  [InputMethod.Qwerty]: 'Standard (QWERTY)',
  [InputMethod.Phonetic]: 'Phonetic (type in Roman)',
  [InputMethod.InScript]: 'InScript (BIS / Unicode)',
  [InputMethod.Remington]: 'Remington GAIL (typewriter)',
};

export const HINDI_FONT_LABEL: Record<HindiFont, string> = {
  [HindiFont.System]: 'System default',
  [HindiFont.Mangal]: 'Mangal (Unicode)',
  [HindiFont.KrutiDev]: 'Kruti Dev (legacy)',
  [HindiFont.Custom]: 'Custom (uploaded)',
};

export const CATEGORY_LABEL: Record<ErrorCategory, string> = {
  [ErrorCategory.MissingChar]: 'Missing character',
  [ErrorCategory.ExtraChar]: 'Extra character',
  [ErrorCategory.WrongChar]: 'Wrong character',
  [ErrorCategory.WrongWord]: 'Wrong word',
  [ErrorCategory.MissingWord]: 'Missing word',
  [ErrorCategory.ExtraWord]: 'Extra word',
  [ErrorCategory.Capitalization]: 'Capitalization',
  [ErrorCategory.Punctuation]: 'Punctuation',
  [ErrorCategory.Transposition]: 'Swapped letters',
  [ErrorCategory.Spacing]: 'Spacing',
};

export const GRAMMAR_MODE_LABEL: Record<GrammarMode, string> = {
  [GrammarMode.Off]: 'Off',
  [GrammarMode.Offline]: 'Mode 1 · On-device (offline)',
  [GrammarMode.Ai]: 'Mode 2 · AI-powered (cloud)',
};

export const SPELL_ENGINE_LABEL: Record<SpellEngine, string> = {
  [SpellEngine.Off]: 'Off',
  [SpellEngine.Builtin]: 'Built-in (nspell) · recommended',
  [SpellEngine.SymSpell]: 'Fuzzy match (low-memory)',
};
