import { QUIZ_BANK_A1A3, QUIZ_BANK_A2 } from "./bank";

/**
 * Quiz przed egzaminem (pytania przykładowe, nie z oficjalnej bazy).
 * Treść pytań jest w plikach tłumaczeń; tu tylko identyfikatory, losowanie i wynik.
 * W treści każdego pytania poprawna odpowiedź ma indeks 0 – kolejność wyświetlania jest losowana.
 */

/** Sekcja ściągi, w której jest temat pytania (kotwica `/cheatsheet#<see>`). */
export type QuizSeeSection = "limits" | "fpv" | "subcategories" | "zones" | "duties" | "never" | "checklist";

export type QuizQuestionRef = { id: string; see?: QuizSeeSection };

export const QUIZ_MODES = {
  /** Szybka powtórka: 10 losowych pytań A1/A3. */
  quick: { bank: QUIZ_BANK_A1A3, count: 10 },
  /** Próbny egzamin A1/A3: 40 pytań, jak w teście online. */
  exam: { bank: QUIZ_BANK_A1A3, count: 40 },
  /** Dodatkowy zakres A2. */
  a2: { bank: QUIZ_BANK_A2, count: 12 },
} as const;

export type QuizMode = keyof typeof QUIZ_MODES;

export const QUIZ_MODE_IDS = Object.keys(QUIZ_MODES) as QuizMode[];

/** Próg zaliczenia testu A1/A3 i egzaminu A2. */
export const QUIZ_PASS_RATIO = 0.75;

export const QUIZ_ANSWER_COUNT = 4;

export type QuizItem = QuizQuestionRef & {
  /** Kolejność wyświetlania odpowiedzi: indeksy z treści (0 = poprawna). */
  order: number[];
};

export function isQuizMode(v: unknown): v is QuizMode {
  return typeof v === "string" && Object.hasOwn(QUIZ_MODES, v);
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Losuje pytania danego trybu i kolejność odpowiedzi w każdym z nich. */
export function drawQuiz(mode: QuizMode, random: () => number = Math.random): QuizItem[] {
  const { bank, count } = QUIZ_MODES[mode];
  const indices = Array.from({ length: QUIZ_ANSWER_COUNT }, (_, i) => i);
  return shuffle(bank, random)
    .slice(0, Math.min(count, bank.length))
    .map((q) => ({ ...q, order: shuffle(indices, random) }));
}

/** Czy wybrana pozycja (indeks na ekranie) jest poprawną odpowiedzią. */
export function isCorrectChoice(item: Pick<QuizItem, "order">, shownIndex: number): boolean {
  return item.order[shownIndex] === 0;
}

/** Pozycja poprawnej odpowiedzi na ekranie. */
export function correctShownIndex(item: Pick<QuizItem, "order">): number {
  return item.order.indexOf(0);
}

export type QuizResult = { correct: number; total: number; percent: number; passed: boolean };

/** Wynik: odpowiedzi to indeksy na ekranie (null = bez odpowiedzi). */
export function scoreQuiz(items: readonly Pick<QuizItem, "order">[], answers: readonly (number | null)[]): QuizResult {
  const total = items.length;
  const correct = items.reduce((n, item, i) => {
    const a = answers[i];
    return n + (a != null && isCorrectChoice(item, a) ? 1 : 0);
  }, 0);
  const percent = total ? Math.round((correct / total) * 100) : 0;
  return { correct, total, percent, passed: total > 0 && correct / total >= QUIZ_PASS_RATIO };
}
