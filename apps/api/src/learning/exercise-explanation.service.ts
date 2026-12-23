import { Injectable } from "@nestjs/common";
import type { ExerciseType, InterfaceLocale } from "@shellty/api-contracts";

import {
  choiceExplanation,
  coversChoiceOptions,
} from "../content/choice-explanations";
import { orderingTranslation } from "../content/ordering-translations";
import { PrismaService } from "../core/prisma.service";
import { textOptions, textValues } from "./exercise-content";

@Injectable()
export class ExerciseExplanationService {
  constructor(private readonly prisma: PrismaService) {}

  async explain(
    locale: InterfaceLocale,
    language: "en" | "th",
    exercise: {
      id: string;
      type: ExerciseType;
      options: unknown;
      explanation: string | null;
    },
    expected: unknown,
  ): Promise<string | undefined> {
    const options = textOptions(exercise.options);
    const expectedValues =
      typeof expected === "string" ? [expected] : textValues(expected);
    const expectedTexts = expectedValues.map(
      (value) => options.find((option) => option.id === value)?.text ?? value,
    );
    if (exercise.type === "gap_fill" && expectedTexts[0]) {
      const dictionaryExplanation = await this.gapDictionaryExplanation(
        locale,
        language,
        exercise.id,
        expectedTexts[0],
      );
      if (dictionaryExplanation) return dictionaryExplanation;
    }
    const localized = await this.translated(
      "exercise",
      exercise.id,
      locale,
      "explanation",
    );
    if (exercise.type === "multiple_choice") {
      // Preserve complete editorial explanations; upgrade old generic feedback
      // by exact option set and answer key, including unselected distractors.
      if (coversChoiceOptions(localized, options)) return localized!;
      if (locale === "en" && coversChoiceOptions(exercise.explanation, options))
        return exercise.explanation!;
      const detailed = choiceExplanation(locale, options, expected);
      if (detailed) return detailed;
    }
    if (localized) return localized;
    if (locale === "en" && exercise.explanation) return exercise.explanation;

    const quoted = expectedTexts.map((value) => `"${value}"`).join(", ");
    if (locale === "pl") {
      if (exercise.type === "ordering")
        return `Poprawna kolejność tworzy zdanie: "${expectedTexts.join(" ")}".`;
      if (exercise.type === "multiple_choice")
        return `Poprawne odpowiedzi to: ${quoted}.`;
      if (exercise.type === "gap_fill" || exercise.type === "typed_answer")
        return `Przykładowa poprawna odpowiedź to ${quoted}.`;
      return quoted ? `Poprawna odpowiedź to ${quoted}.` : undefined;
    }
    if (locale === "th")
      return quoted
        ? `คำตอบที่ถูกต้องคือ ${quoted}`
        : (exercise.explanation ?? undefined);
    return (
      exercise.explanation ??
      (quoted ? `The correct answer is ${quoted}.` : undefined)
    );
  }

  async orderingAnswerTranslation(
    exerciseId: string,
    sentence: string,
    locale: InterfaceLocale,
  ): Promise<string | undefined> {
    const reviewed = await this.translated(
      "exercise",
      exerciseId,
      locale,
      "answerTranslation",
    );
    return reviewed?.trim() || orderingTranslation(sentence, locale);
  }

  private async gapDictionaryExplanation(
    locale: InterfaceLocale,
    language: "en" | "th",
    exerciseId: string,
    answer: string,
  ): Promise<string | undefined> {
    const record = await this.prisma.exercise.findUnique({
      where: { id: exerciseId },
      select: {
        prompt: true,
        revision: {
          select: {
            vocabularyLinks: {
              select: { vocabulary: { select: { id: true, term: true } } },
            },
          },
        },
      },
    });
    if (!record) return undefined;
    const normalized = (value: string) =>
      value.normalize("NFKC").trim().toLocaleLowerCase();
    const singular = (value: string) =>
      language === "en" && value.endsWith("s") ? value.slice(0, -1) : value;
    const normalizedAnswer = normalized(answer);
    const vocabulary = record.revision.vocabularyLinks
      .map((link) => link.vocabulary)
      .find((entry) => {
        const term = normalized(entry.term);
        return (
          term === normalizedAnswer ||
          singular(term) === singular(normalizedAnswer)
        );
      });
    if (!vocabulary) return undefined;
    const translation = await this.translated(
      "vocabulary_entry",
      vocabulary.id,
      locale,
      "definition",
    );
    if (!translation) return undefined;
    const completed = record.prompt.replace(/_{2,}|\.{3,}/u, answer);
    if (locale === "pl")
      return `„${answer}” oznacza „${translation}”. To słowo pasuje znaczeniowo i gramatycznie; po jego wstawieniu powstaje pełne zdanie: „${completed}”.`;
    if (locale === "th")
      return `“${answer}” หมายถึง “${translation}” คำนี้เหมาะกับบริบทและไวยากรณ์ เมื่อเติมแล้วจะได้ประโยคเต็มว่า “${completed}”`;
    return `“${answer}” means “${translation}”. It fits the meaning and grammar of the sentence; the complete sentence is: “${completed}”.`;
  }

  private async translated(
    entityType: string,
    entityId: string,
    locale: InterfaceLocale,
    field: string,
  ): Promise<string | undefined> {
    const translation = await this.prisma.translation.findUnique({
      where: {
        entityType_entityId_locale_field: {
          entityType,
          entityId,
          locale,
          field,
        },
      },
    });
    return translation?.value;
  }
}
