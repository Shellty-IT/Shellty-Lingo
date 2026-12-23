import type {
  ExerciseTutorHintResult,
  InterfaceLocale,
} from "@shellty/api-contracts";

const hintFocuses = new Set<string | null>([
  "meaning",
  "grammar",
  "vocabulary",
  "word_order",
]);

export const exerciseHintResult = (
  exerciseId: string,
  stored: {
    hint: string | null;
    focus: string | null;
    provider: string | null;
  },
): ExerciseTutorHintResult | undefined =>
  stored.hint && hintFocuses.has(stored.focus)
    ? {
        exerciseId,
        hint: stored.hint,
        focus: stored.focus as ExerciseTutorHintResult["focus"],
        dynamic: stored.provider !== "local",
      }
    : undefined;

const normalizedTypedAnswer = (value: string): string =>
  value.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");

const foldedAnswer = (value: string): string =>
  normalizedTypedAnswer(value).normalize("NFKD").replace(/\p{M}/gu, "");

const editDistance = (left: string, right: string): number => {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    let diagonal = row[0]!;
    row[0] = leftIndex;
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const previous = row[rightIndex]!;
      row[rightIndex] = Math.min(
        row[rightIndex]! + 1,
        row[rightIndex - 1]! + 1,
        diagonal + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
      diagonal = previous;
    }
  }
  return row[right.length]!;
};

export const hintRevealsReferenceAnswer = (
  hint: string,
  referenceAnswers: string[],
): boolean => {
  const foldedHint = foldedAnswer(hint);
  const hintTokens = foldedHint.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const compactHint = foldedHint.replace(/[^\p{L}\p{N}]/gu, "");
  return referenceAnswers.some((reference) => {
    const foldedReference = foldedAnswer(reference);
    if (!foldedReference) return false;
    if (foldedReference.includes(" ") && foldedHint.includes(foldedReference))
      return true;
    const referenceTokens = foldedReference
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
    if (
      referenceTokens.length === 1 &&
      referenceTokens.some((referenceToken) =>
        hintTokens.some(
          (hintToken) =>
            hintToken === referenceToken ||
            (referenceToken.length >= 5 &&
              Math.abs(hintToken.length - referenceToken.length) <= 1 &&
              editDistance(hintToken, referenceToken) <= 1),
        ),
      )
    )
      return true;
    const compactReference = foldedReference.replace(/[^\p{L}\p{N}]/gu, "");
    if (
      referenceTokens.length > 1 &&
      compactReference.length >= 5 &&
      compactHint.includes(compactReference)
    )
      return true;
    if (referenceTokens.length !== 1 || compactReference.length < 3)
      return false;
    const escapedLetters = [...compactReference].map((letter) =>
      letter.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    );
    return new RegExp(
      `(?:^|[^\\p{L}\\p{N}])${escapedLetters.join("[^\\p{L}\\p{N}]+")}(?:$|[^\\p{L}\\p{N}])`,
      "u",
    ).test(foldedHint);
  });
};

export const fallbackExerciseHint = (
  locale: InterfaceLocale,
  type: "typed_answer" | "gap_fill",
): string => {
  const hints = {
    pl: {
      gap_fill: "Przeczytaj całe zdanie i sprawdź, jaka forma pasuje do luki.",
      typed_answer:
        "Wróć do polecenia. Ułóż odpowiedź własnymi słowami i sprawdź jej sens.",
    },
    en: {
      gap_fill: "Read the whole sentence and check which form fits the gap.",
      typed_answer:
        "Return to the task. Write your answer in your own words and check its meaning.",
    },
    th: {
      gap_fill: "อ่านทั้งประโยคแล้วดูว่ารูปคำแบบใดเหมาะกับช่องว่าง",
      typed_answer: "อ่านคำสั่งอีกครั้ง แล้วเขียนคำตอบด้วยคำของคุณเอง",
    },
  };
  return hints[locale][type];
};
