import { Inject, Injectable, Optional } from "@nestjs/common";
import {
  orderingTileText,
  type CourseCategory,
  type CourseLanguage,
  type ExerciseType,
  type InterfaceLocale,
  type LearningSessionResponse,
} from "@shellty/api-contracts";

import {
  TRANSLATION_AI_PROVIDER,
  type TranslationAi,
} from "../ai/ai-translation";
import { orderingTranslation } from "../content/ordering-translations";
import { PrismaService } from "../core/prisma.service";
import { parseLanguage } from "../core/request-input";
import { isRecord } from "../core/type-guards";
import { localizedOptions, orderingSentence } from "./exercise-content";
import { exerciseHintResult } from "./exercise-hint-engine";
import {
  compactPromptTranslation,
  listeningSentence,
  matchingChoices,
  presentationOptions,
} from "./exercise-presentation-engine";
import { orderingParts } from "./ordering-parts";

type PresentedExercise = LearningSessionResponse["exercises"][number];

type LessonExercise = {
  id: string;
  type: ExerciseType;
  prompt: string;
  instructions: string | null;
  options: unknown;
  answer: unknown;
  mediaAssetId: string | null;
  position: number;
  skillKey?: string | null;
  learningObjective?: string | null;
  interaction?: unknown;
};

type LessonSession = {
  id: string;
  result?: unknown;
  attempts: Array<{ exerciseId: string; correct: boolean; score: number }>;
};

type Lesson = {
  slug: string;
  module: {
    course: { slug: string; language: string; level: string; category: string };
  };
};

type LessonRevision = {
  id: string;
  title: string;
  summary: string | null;
  estimatedMinutes: number;
  exercises: LessonExercise[];
};

type StoredTranslation = {
  entityType: string;
  entityId: string;
  locale: string;
  field: string;
  value: string;
  verifiedAt: Date | null;
};

type LessonLanguages = {
  interfaceLocale: InterfaceLocale;
  targetLocale: CourseLanguage;
};

const translated = (
  translations: StoredTranslation[],
  entityType: string,
  entityId: string,
  locale: string,
  field: string,
): StoredTranslation | undefined =>
  translations.find(
    (item) =>
      item.entityType === entityType &&
      item.entityId === entityId &&
      item.locale === locale &&
      item.field === field,
  );

@Injectable()
export class LessonPresentationService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(TRANSLATION_AI_PROVIDER)
    private readonly translator?: TranslationAi | null,
  ) {}

  async present(
    session: LessonSession,
    lesson: Lesson,
    revision: LessonRevision,
    resumed: boolean,
    interfaceLocale: InterfaceLocale,
  ): Promise<LearningSessionResponse> {
    const { course } = lesson.module;
    const targetLocale = parseLanguage(course.language);
    const languages = { interfaceLocale, targetLocale };
    const [translations, tutorHints] = await Promise.all([
      this.translations(revision, languages),
      this.prisma.exerciseTutorHint.findMany({
        where: { sessionId: session.id, status: "ready" },
        select: { exerciseId: true, hint: true, focus: true, provider: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    const revisionText = (field: string) =>
      translated(
        translations,
        "lesson_revision",
        revision.id,
        interfaceLocale,
        field,
      )?.value;
    const title = revisionText("title") ?? revision.title;
    const summary =
      revisionText("summary") ??
      (interfaceLocale === "pl"
        ? `Przećwicz temat: ${title}.`
        : interfaceLocale === "th"
          ? `ฝึกหัวข้อ: ${title}`
          : revision.summary);
    const exercises = await Promise.all(
      revision.exercises.map(async (exercise) =>
        this.presentExercise(
          session,
          exercise,
          translations,
          languages,
          await this.sentenceTranslation(exercise, translations, languages),
        ),
      ),
    );
    return {
      sessionId: session.id,
      resumed,
      interfaceLocale,
      lesson: {
        slug: lesson.slug,
        title,
        summary,
        estimatedMinutes: revision.estimatedMinutes,
      },
      course: {
        slug: course.slug,
        language: targetLocale,
        level: course.level,
        category: course.category as CourseCategory,
      },
      exercises,
      attempts: session.attempts.map((attempt) => ({
        exerciseId: attempt.exerciseId,
        correct: attempt.correct,
        score: attempt.score,
      })),
      hints: tutorHints.flatMap(
        (stored) => exerciseHintResult(stored.exerciseId, stored) ?? [],
      ),
    };
  }

  private translations(
    revision: LessonRevision,
    { interfaceLocale, targetLocale }: LessonLanguages,
  ): Promise<StoredTranslation[]> {
    return this.prisma.translation.findMany({
      where: {
        OR: [
          {
            entityType: "lesson_revision",
            entityId: revision.id,
            locale: interfaceLocale,
            field: { in: ["title", "summary"] },
          },
          {
            entityType: "exercise",
            entityId: { in: revision.exercises.map((exercise) => exercise.id) },
            locale: { in: [...new Set([interfaceLocale, targetLocale])] },
            field: {
              in: [
                "prompt",
                "instructions",
                "learningObjective",
                "options",
                "answerTranslation",
                "sentenceTranslation",
              ],
            },
          },
        ],
      },
    });
  }

  private async sentenceTranslation(
    exercise: LessonExercise,
    translations: StoredTranslation[],
    { interfaceLocale, targetLocale }: LessonLanguages,
  ): Promise<string | undefined> {
    const ordering = exercise.type === "ordering";
    if (!ordering && exercise.type !== "listening") return undefined;
    const reviewed = (field: string) =>
      translated(translations, "exercise", exercise.id, interfaceLocale, field)
        ?.value;
    const stored =
      reviewed("sentenceTranslation") ??
      (ordering ? reviewed("answerTranslation") : undefined);
    if (stored) return stored;
    const sentence = ordering
      ? orderingSentence(exercise.options, exercise.answer)
      : listeningSentence(exercise.prompt);
    const authored = ordering
      ? orderingTranslation(sentence, interfaceLocale)
      : undefined;
    if (authored) return authored;
    if (!sentence || !this.translator || interfaceLocale === targetLocale)
      return undefined;
    try {
      const translation = await this.translator.translate({
        text: sentence,
        sourceLanguage: targetLocale,
        targetLocale: interfaceLocale,
      });
      return translation.trim() || undefined;
    } catch {
      // A translation outage must not prevent the lesson from opening.
      return undefined;
    }
  }

  private presentExercise(
    session: LessonSession,
    exercise: LessonExercise,
    translations: StoredTranslation[],
    { interfaceLocale, targetLocale }: LessonLanguages,
    sentenceTranslation: string | undefined,
  ): PresentedExercise {
    const localized = (field: string, locale: string = interfaceLocale) =>
      translated(translations, "exercise", exercise.id, locale, field);
    const correction =
      isRecord(exercise.interaction) &&
      exercise.interaction["kind"] === "correct_fragment"
        ? exercise.interaction
        : undefined;
    const controlCorrection =
      isRecord(session.result) &&
      isRecord(session.result["experiment"]) &&
      session.result["experiment"]["cohort"] === "control"
        ? correction
        : undefined;
    const sourcePrompt =
      localized("prompt", targetLocale)?.value ?? exercise.prompt;
    const prompt =
      exercise.type === "listening"
        ? listeningSentence(sourcePrompt)
        : sourcePrompt;
    const promptTranslation =
      exercise.type === "ordering" || exercise.type === "listening"
        ? sentenceTranslation
        : compactPromptTranslation(prompt, localized("prompt")?.value);
    const matching = matchingChoices(
      exercise.id,
      exercise.options,
      exercise.answer,
    );
    const options = localizedOptions(
      exercise.options,
      localized("options")?.value,
    );
    const storedInstructions = localized("instructions");
    const localizedInstructions = storedInstructions?.verifiedAt
      ? storedInstructions.value
      : undefined;
    const instructions = controlCorrection
      ? undefined
      : (localizedInstructions ?? exercise.instructions);
    const selectionCount =
      exercise.type === "multiple_choice" &&
      isRecord(exercise.answer) &&
      Array.isArray(exercise.answer["correct"])
        ? exercise.answer["correct"].length
        : undefined;
    return {
      id: exercise.id,
      type: exercise.type,
      ...(exercise.skillKey ? { skillKey: exercise.skillKey } : {}),
      ...(exercise.learningObjective
        ? {
            learningObjective:
              localized("learningObjective")?.value ??
              exercise.learningObjective,
          }
        : {}),
      ...(correction &&
      !controlCorrection &&
      typeof correction["before"] === "string" &&
      typeof correction["fragment"] === "string" &&
      typeof correction["after"] === "string"
        ? {
            interaction: correction as NonNullable<
              PresentedExercise["interaction"]
            >,
          }
        : {}),
      prompt: controlCorrection
        ? `${String(controlCorrection["before"])}___${String(controlCorrection["after"])}`
        : prompt,
      ...(!controlCorrection &&
      promptTranslation &&
      promptTranslation !== prompt
        ? { promptTranslation }
        : {}),
      position: exercise.position,
      answerLanguage: targetLocale,
      ...(selectionCount ? { responseConstraints: { selectionCount } } : {}),
      ...(instructions
        ? {
            instructions,
            instructionsLocale: localizedInstructions
              ? interfaceLocale
              : ("en" as const),
          }
        : {}),
      ...(matching ? { matching } : {}),
      ...(exercise.type !== "matching" && Array.isArray(options)
        ? {
            options: presentationOptions(
              session.id,
              exercise.id,
              exercise.type === "ordering"
                ? orderingParts(
                    exercise.options,
                    exercise.answer,
                    options,
                    targetLocale,
                  ).map((part) => ({
                    ...part,
                    text: orderingTileText(part.text),
                  }))
                : options,
              exercise.type === "ordering",
            ),
          }
        : {}),
      ...(exercise.mediaAssetId ? { mediaAssetId: exercise.mediaAssetId } : {}),
    };
  }
}
