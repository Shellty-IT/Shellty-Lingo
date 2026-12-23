import { createHash } from "node:crypto";

import { BadRequestException, ConflictException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import { learningTracks } from "../../prisma/learning-tracks";
import type { Prisma } from "../generated/prisma/client";
import {
  legacyPlacementQuestionsFor,
  PLACEMENT_QUESTION_COUNT,
} from "./learning-engine";
import { LearningContext } from "./learning-support";
import { AnswerAssessmentService } from "./answer-assessment.service";
import { ExerciseExplanationService } from "./exercise-explanation.service";
import { LessonPresentationService } from "./lesson-presentation.service";
import { LessonSessionService } from "./lesson-session.service";
import { PlacementService } from "./placement.service";
import { ReviewService } from "./review.service";

const lessonService = (
  prisma: object,
  context: unknown,
  options: {
    assessor?: unknown;
    translator?: unknown;
    courseStructure?: unknown;
  } = {},
) => {
  const client = {
    translation: { findUnique: () => Promise.resolve(null) },
    exercise: { findUnique: () => Promise.resolve(null) },
    ...prisma,
  } as never;
  return new LessonSessionService(
    client,
    context as never,
    {} as never,
    (options.courseStructure ?? {}) as never,
    new LessonPresentationService(client, options.translator as never),
    new ExerciseExplanationService(client),
    new AnswerAssessmentService(options.assessor as never),
  );
};

const context = (prisma: unknown): LearningContext =>
  new LearningContext(prisma as never, { log: vi.fn() } as never);

describe("seeded Polish vocabulary meanings", () => {
  it("does not reuse an English definition as the Polish meaning", () => {
    const missing = learningTracks
      .filter((track) => track.language === "en")
      .flatMap((track) => track.modules)
      .flatMap((module) => module.lessons)
      .flatMap((lesson) => lesson.vocabulary ?? [])
      .filter((entry) => entry.translations.pl === entry.translations.en)
      .map((entry) => entry.term);

    expect(missing).toEqual([]);
  });
});

describe("review queue presentation", () => {
  it("shows the Polish meaning of a vocabulary card even when its saved definition is English", async () => {
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-user-1",
          currentLevel: "B1",
        }),
      },
      reviewItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "review-root-cause",
            level: "B1",
            vocabularyId: "vocabulary-root-cause",
            sourceKey: "vocabulary:vocabulary-root-cause",
            sourceText: "root cause",
            translation: "the underlying reason a problem happened",
            explanation: "the underlying reason a problem happened",
            context: "IT B1: incidents and architecture",
            dueAt: new Date("2026-09-23T08:00:00Z"),
            repetitions: 0,
          },
        ]),
      },
      exercise: { findMany: vi.fn().mockResolvedValue([]) },
      vocabularyEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "vocabulary-root-cause",
            term: "root cause",
            partOfSpeech: null,
            definition: "the underlying reason a problem happened",
          },
        ]),
      },
      translation: {
        findMany: vi.fn().mockResolvedValue([
          {
            entityType: "vocabulary_entry",
            entityId: "vocabulary-root-cause",
            field: "definition",
            value: "pierwotna przyczyna problemu",
          },
          {
            entityType: "vocabulary_entry",
            entityId: "vocabulary-root-cause",
            field: "usageTip",
            value:
              "Przykład użycia: „We fixed the error but have not found the root cause.”",
          },
        ]),
      },
    };
    const service = new ReviewService(
      prisma as never,
      context(prisma),
      new AnswerAssessmentService(),
    );

    const result = await service.reviews("user-1", "en", "pl");

    expect(result[0]).toMatchObject({
      translation: "pierwotna przyczyna problemu",
      explanation:
        "„root cause” po polsku: „pierwotna przyczyna problemu”. Definicja po angielsku: the underlying reason a problem happened.",
      usageTip:
        "Przykład użycia: „We fixed the error but have not found the root cause.”",
      answer: {
        mode: "text",
        acceptedAnswers: [
          "pierwotna przyczyna problemu",
          "the underlying reason a problem happened",
        ],
        expectedAnswer: "pierwotna przyczyna problemu",
      },
    });
  });

  it("makes a written review task explicit and uses its Polish instruction", async () => {
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-user-1",
          currentLevel: "B2",
        }),
      },
      reviewItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "review-clarify",
            vocabularyId: null,
            sourceKey: "exercise:exercise-clarify",
            sourceText:
              "Ask the other person to clarify a challenging question.",
            translation: null,
            context: "Presentations and challenging questions",
            dueAt: new Date("2026-09-23T08:00:00Z"),
            repetitions: 0,
          },
        ]),
      },
      exercise: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "exercise-clarify",
            type: "typed_answer",
            options: null,
            answer: {
              accepted: [
                "Could you clarify which aspect you would like me to address",
              ],
            },
            explanation: null,
          },
        ]),
      },
      vocabularyEntry: { findMany: vi.fn().mockResolvedValue([]) },
      translation: {
        findMany: vi.fn().mockResolvedValue([
          {
            entityType: "exercise",
            entityId: "exercise-clarify",
            field: "prompt",
            value:
              "Napisz po angielsku: Czy możesz doprecyzować, który aspekt mam omówić?",
          },
        ]),
      },
    };
    const service = new ReviewService(
      prisma as never,
      context(prisma),
      new AnswerAssessmentService(),
    );

    const result = await service.reviews("user-1", "en", "pl");

    expect(result[0]?.sourceText).toBe(
      "Napisz po angielsku pełne zdanie. Czy możesz doprecyzować, który aspekt mam omówić?",
    );
    expect(result[0]?.answer).toMatchObject({
      mode: "self_assess",
      expectedAnswer:
        "Could you clarify which aspect you would like me to address",
    });
  });

  it("asks for a Thai answer in a Thai writing review", async () => {
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-user-th",
          currentLevel: "A2",
        }),
      },
      reviewItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "review-thai",
            vocabularyId: null,
            sourceKey: "exercise:thai-writing",
            sourceText: "Write in Thai: I don't understand.",
            translation: null,
            context: "Useful Thai phrases",
            dueAt: new Date("2026-09-23T08:00:00Z"),
            repetitions: 0,
          },
        ]),
      },
      exercise: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "thai-writing",
            type: "typed_answer",
            options: null,
            answer: { accepted: ["ไม่เข้าใจ"] },
            explanation: null,
          },
        ]),
      },
      vocabularyEntry: { findMany: vi.fn().mockResolvedValue([]) },
      translation: {
        findMany: vi.fn().mockResolvedValue([
          {
            entityType: "exercise",
            entityId: "thai-writing",
            field: "prompt",
            value: "Napisz po tajsku: Nie rozumiem.",
          },
        ]),
      },
    };
    const service = new ReviewService(
      prisma as never,
      context(prisma),
      new AnswerAssessmentService(),
    );

    const result = await service.reviews("user-1", "th", "pl");

    expect(result[0]?.sourceText).toBe(
      "Napisz odpowiedź po tajsku. Nie rozumiem.",
    );
    expect(result[0]?.answer).toMatchObject({
      mode: "self_assess",
      expectedAnswer: "ไม่เข้าใจ",
    });
  });

  it("keeps the transcript behind audio in a listening review", async () => {
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-user-1",
          currentLevel: "B1",
        }),
      },
      reviewItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "review-listening",
            vocabularyId: null,
            sourceKey: "exercise:listening-1",
            sourceText: "Listen: Can we move the deadline?",
            translation: null,
            context: "Business meeting",
            dueAt: new Date("2026-09-23T08:00:00Z"),
            repetitions: 0,
          },
        ]),
      },
      exercise: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "listening-1",
            type: "listening",
            options: [
              { id: "a", text: "Yes, let's discuss a new date." },
              { id: "b", text: "The office is upstairs." },
            ],
            answer: { correct: "a" },
            explanation: null,
          },
        ]),
      },
      vocabularyEntry: { findMany: vi.fn().mockResolvedValue([]) },
      translation: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const service = new ReviewService(
      prisma as never,
      context(prisma),
      new AnswerAssessmentService(),
    );

    const result = await service.reviews("user-1", "en", "pl");

    expect(result[0]).toMatchObject({
      sourceText: "Posłuchaj wypowiedzi i wybierz odpowiedź.",
      audioPrompt: { language: "en", text: "Can we move the deadline?" },
    });
    expect(result[0]?.sourceText).not.toContain("deadline");
  });

  it("returns answer controls with a Polish explanation and usage tip", async () => {
    const item = {
      id: "review-1",
      userCourseId: "course-user-1",
      level: "A1",
      vocabularyId: null,
      sourceKey: "exercise:exercise-1",
      sourceText: 'What does the waiter mean by "Certainly, one moment"?',
      translation:
        '"Certainly" confirms agreement, and "one moment" means shortly.',
      explanation: "Old English explanation from a previous attempt.",
      usageTip: "Old English usage tip.",
      context: "Asking for the bill",
      dueAt: new Date("2026-08-26T08:00:00Z"),
      repetitions: 0,
    };
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-user-1",
          userId: "user-1",
          language: "en",
          currentLevel: "A1",
        }),
      },
      reviewItem: { findMany: vi.fn().mockResolvedValue([item]) },
      exercise: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "exercise-1",
            type: "single_choice",
            options: [
              { id: "a", text: "They will bring it soon." },
              { id: "b", text: "They refuse to bring it." },
            ],
            answer: { correct: "a" },
            explanation:
              '"Certainly" confirms agreement, and "one moment" means shortly.',
          },
        ]),
      },
      vocabularyEntry: { findMany: vi.fn().mockResolvedValue([]) },
      translation: {
        findMany: vi.fn().mockResolvedValue([
          {
            entityType: "exercise",
            entityId: "exercise-1",
            field: "prompt",
            value: "Co oznacza odpowiedź kelnera „Certainly, one moment”?",
          },
          {
            entityType: "exercise",
            entityId: "exercise-1",
            field: "explanation",
            value:
              '"Certainly" potwierdza zgodę, a "one moment" oznacza "chwileczkę".',
          },
          {
            entityType: "exercise",
            entityId: "exercise-1",
            field: "usageTip",
            value: "Użyj „Certainly” jako uprzejmego potwierdzenia prośby.",
          },
          {
            entityType: "exercise",
            entityId: "exercise-1",
            field: "options",
            value: JSON.stringify([
              { id: "a", text: "Przyniosą to za chwilę." },
              { id: "b", text: "Odmawiają przyniesienia tego." },
            ]),
          },
        ]),
      },
    };
    const service = new ReviewService(
      prisma as never,
      context(prisma),
      new AnswerAssessmentService(),
    );

    const result = await service.reviews("user-1", "en", "pl");

    const reviewQuery = prisma.reviewItem.findMany.mock.calls[0]?.[0] as
      | { where: { level: string } }
      | undefined;
    expect(reviewQuery?.where.level).toBe("A1");

    expect(result[0]).toMatchObject({
      sourceText: "Co oznacza odpowiedź kelnera „Certainly, one moment”?",
      explanation:
        '"Certainly" potwierdza zgodę, a "one moment" oznacza "chwileczkę".',
      usageTip: "Użyj „Certainly” jako uprzejmego potwierdzenia prośby.",
      answer: {
        mode: "single_choice",
        correctOptionIds: ["a"],
      },
    });
    expect(result[0]?.answer).toHaveProperty("options", [
      { id: "a", text: "Przyniosą to za chwilę." },
      { id: "b", text: "Odmawiają przyniesienia tego." },
    ]);
    const translationQuery = prisma.translation.findMany.mock.calls[0]?.[0] as
      | { where: { locale: string } }
      | undefined;
    expect(translationQuery?.where.locale).toBe("pl");
  });

  it("returns a typed missing-word task for a gap-fill review", async () => {
    const item = {
      id: "review-gap",
      userCourseId: "course-user-1",
      vocabularyId: null,
      sourceKey: "exercise:gap-exercise",
      sourceText: "Complete the gap: The report is ___ on Friday.",
      translation: 'The gap can be completed with "due".',
      context: "Workplace vocabulary",
      dueAt: new Date("2026-08-26T08:00:00Z"),
      repetitions: 0,
    };
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-user-1",
          userId: "user-1",
          language: "en",
        }),
      },
      reviewItem: { findMany: vi.fn().mockResolvedValue([item]) },
      exercise: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "gap-exercise",
            type: "gap_fill",
            options: null,
            answer: { accepted: ["due"] },
            explanation: 'The gap can be completed with "due".',
          },
        ]),
      },
      vocabularyEntry: { findMany: vi.fn().mockResolvedValue([]) },
      translation: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const service = new ReviewService(
      prisma as never,
      context(prisma),
      new AnswerAssessmentService(),
    );

    const result = await service.reviews("user-1", "en", "en");

    expect(result[0]?.answer).toEqual({
      mode: "text",
      acceptedAnswers: ["due"],
      expectedAnswer: "due",
    });
    expect(result[0]).toMatchObject({
      sourceText: "The report is ___ on Friday.",
      usageTip: "Complete sentence: “The report is due on Friday.”",
      ratingIntervalsMinutes: {
        again: 10,
        hard: 720,
        good: 1440,
        easy: 5760,
      },
    });
  });

  it("keeps the review queue usable when teaching enrichment fails", async () => {
    const item = {
      id: "review-legacy",
      userCourseId: "course-user-1",
      vocabularyId: null,
      sourceKey: "exercise:legacy-exercise",
      sourceText: "Could you send me the report?",
      translation: "Czy możesz wysłać mi raport?",
      context: "Polite requests",
      dueAt: new Date("2026-08-26T08:00:00Z"),
      repetitions: 2,
    };
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-user-1",
          userId: "user-1",
          language: "en",
        }),
      },
      reviewItem: { findMany: vi.fn().mockResolvedValue([item]) },
      exercise: {
        findMany: vi.fn().mockRejectedValue(new Error("Invalid legacy row")),
      },
      vocabularyEntry: { findMany: vi.fn().mockResolvedValue([]) },
      translation: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const logger = { log: vi.fn(), warn: vi.fn() };
    const service = new ReviewService(
      prisma as never,
      new LearningContext(prisma as never, logger as never),
      new AnswerAssessmentService(),
    );

    const result = await service.reviews("user-1", "en", "pl");

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: item.id,
      sourceText: item.sourceText,
      answer: {
        mode: "text",
        acceptedAnswers: [item.translation],
        expectedAnswer: item.translation,
      },
    });
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "review_queue_enrichment_failed" }),
      "ReviewService",
    );
  });
});

describe("learning services idempotency", () => {
  it("returns a Polish task explanation and a separate English prompt", async () => {
    const revision = {
      id: "revision-1",
      status: "published",
      title: "Ordering politely",
      summary: "Use a polite request.",
      estimatedMinutes: 10,
      exercises: [
        {
          id: "exercise-1",
          level: "A1",
          type: "single_choice",
          prompt: 'Which word fits? "It\'s very ___ today, take a jacket."',
          instructions: null,
          options: [
            { id: "a", text: "Could I have the menu, please?" },
            { id: "b", text: "Give me menu." },
            { id: "c", text: "Could you show me the menu?" },
            { id: "d", text: "Menu give now." },
          ],
          mediaAssetId: null,
          position: 1,
        },
        {
          id: "exercise-2",
          level: "A1",
          type: "matching",
          prompt: "Match each word with its meaning.",
          instructions: null,
          options: [
            { id: "coffee", text: "coffee" },
            { id: "water", text: "water" },
            { id: "kawa", text: "kawa" },
            { id: "woda", text: "woda" },
          ],
          answer: { pairs: { coffee: "kawa", water: "woda" } },
          mediaAssetId: null,
          position: 2,
        },
        {
          id: "exercise-3",
          level: "A1",
          type: "single_choice",
          prompt: "What does \u201con track\u201d mean in this context?",
          instructions: null,
          options: [
            { id: "a", text: "progressing according to plan" },
            { id: "b", text: "outside the agreed scope" },
          ],
          mediaAssetId: null,
          position: 3,
        },
        {
          id: "exercise-4",
          level: "A1",
          type: "ordering",
          prompt: "Put the parts in a natural order.",
          instructions: null,
          options: [
            { id: "w1", text: "Given the current constraints," },
            { id: "w2", text: "the revised plan" },
            { id: "w3", text: "appears to be" },
            { id: "w4", text: "the most feasible option." },
          ],
          answer: { correct: ["w1", "w2", "w3", "w4"] },
          mediaAssetId: null,
          position: 4,
        },
        {
          id: "exercise-5",
          level: "A1",
          type: "listening",
          prompt:
            "Listen: We can mitigate the delivery risk by allocating an additional engineer.",
          instructions: null,
          options: [
            {
              id: "a",
              text: "Assigning another engineer could reduce the risk.",
            },
            { id: "b", text: "The team should ignore the risk." },
          ],
          answer: { correct: "a" },
          mediaAssetId: null,
          position: 5,
        },
      ],
    };
    const prisma = {
      exerciseTutorHint: { findMany: vi.fn().mockResolvedValue([]) },
      lesson: {
        findFirst: vi
          .fn<(input: Prisma.LessonFindFirstArgs) => Promise<unknown>>()
          .mockResolvedValue({
            id: "lesson-1",
            slug: "polite-requests",
            premium: false,
            module: {
              course: {
                id: "course-1",
                slug: "english-a1",
                language: "en",
                level: "A1",
                category: "general",
              },
            },
            publishedRevision: revision,
          }),
      },
      learningSession: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({
          id: "session-1",
          attempts: [],
        }),
      },
      lessonProgress: {
        upsert: vi
          .fn<(input: Prisma.LessonProgressUpsertArgs) => Promise<unknown>>()
          .mockResolvedValue({ status: "completed" }),
        updateMany: vi.fn(),
      },
      translation: {
        findMany: vi.fn().mockResolvedValue([
          {
            entityType: "lesson_revision",
            entityId: "revision-1",
            locale: "pl",
            field: "title",
            value: "Uprzejme zamawianie",
          },
          {
            entityType: "lesson_revision",
            entityId: "revision-1",
            locale: "pl",
            field: "summary",
            value: "Przećwicz temat: Uprzejme zamawianie.",
          },
          {
            entityType: "exercise",
            entityId: "exercise-1",
            locale: "pl",
            field: "prompt",
            value: 'Które słowo pasuje: "It\'s very ___ today, take a jacket."',
          },
          {
            entityType: "exercise",
            entityId: "exercise-1",
            locale: "en",
            field: "prompt",
            value: 'Which word fits? "It\'s very ___ today, take a jacket."',
          },
          {
            entityType: "exercise",
            entityId: "exercise-1",
            locale: "pl",
            field: "options",
            value: JSON.stringify([
              { id: "a", text: "Czy mogę prosić o menu?" },
              { id: "b", text: "Daj mi menu." },
              { id: "c", text: "Czy możesz pokazać mi menu?" },
              { id: "d", text: "Menu daj teraz." },
            ]),
          },
          {
            entityType: "exercise",
            entityId: "exercise-3",
            locale: "pl",
            field: "prompt",
            value: "Co w tym kontekście oznacza \u201eon track\u201d?",
          },
          {
            entityType: "exercise",
            entityId: "exercise-3",
            locale: "en",
            field: "prompt",
            value: "What does \u201con track\u201d mean in this context?",
          },
          {
            entityType: "exercise",
            entityId: "exercise-4",
            locale: "pl",
            field: "answerTranslation",
            value:
              "Biorąc pod uwagę obecne ograniczenia, zmieniony plan wydaje się najbardziej wykonalną opcją.",
          },
          {
            entityType: "exercise",
            entityId: "exercise-5",
            locale: "pl",
            field: "sentenceTranslation",
            value:
              "Możemy ograniczyć ryzyko dostawy, przydzielając dodatkowego inżyniera.",
          },
        ]),
      },
    };
    const learningContext = {
      userCourse: vi
        .fn()
        .mockResolvedValue({ id: "user-course-1", currentLevel: "A1" }),
      event: vi.fn(),
    };
    const service = lessonService(prisma, learningContext);

    const result = await service.startLesson(
      "user-1",
      "english-a1",
      "polite-requests",
      {
        interfaceLocale: "pl",
        idempotencyKey: "lesson:start:1",
        moduleSlug: "restaurant",
      },
    );

    expect(prisma.lesson.findFirst.mock.calls[0]?.[0].where).toMatchObject({
      module: { slug: "restaurant" },
    });
    expect(
      prisma.lessonProgress.upsert.mock.calls[0]?.[0].update,
    ).not.toHaveProperty("status");
    expect(prisma.lessonProgress.updateMany).not.toHaveBeenCalled();
    expect(result.lesson.title).toBe("Uprzejme zamawianie");
    expect(result.lesson.summary).toBe("Przećwicz temat: Uprzejme zamawianie.");
    expect(result.exercises[0]).toMatchObject({
      promptTranslation: "Które słowo pasuje",
      prompt: 'Which word fits? "It\'s very ___ today, take a jacket."',
    });
    expect(result.exercises[0]?.options?.map((option) => option.id)).toEqual([
      "c",
      "b",
      "d",
      "a",
    ]);
    expect(
      result.exercises[0]?.options?.find((option) => option.id === "a")?.text,
    ).toBe("Czy mogę prosić o menu?");
    expect(result.exercises[1]).toMatchObject({
      matching: {
        left: [
          { id: "coffee", text: "coffee" },
          { id: "water", text: "water" },
        ],
      },
    });
    expect(result.exercises[2]).toMatchObject({
      prompt: "What does \u201con track\u201d mean in this context?",
      promptTranslation: "Co w tym kontekście oznacza \u201eon track\u201d?",
    });
    expect(result.exercises[3]?.promptTranslation).toBe(
      "Biorąc pod uwagę obecne ograniczenia, zmieniony plan wydaje się najbardziej wykonalną opcją.",
    );
    expect(result.exercises[3]?.options).toHaveLength(4);
    expect(result.exercises[3]?.options?.map((option) => option.text)).toEqual(
      expect.arrayContaining([
        "Given the current constraints",
        "The revised plan",
        "Appears to be",
        "The most feasible option",
      ]),
    );

    expect(result.exercises[4]).toMatchObject({
      prompt:
        "We can mitigate the delivery risk by allocating an additional engineer.",
      promptTranslation:
        "Możemy ograniczyć ryzyko dostawy, przydzielając dodatkowego inżyniera.",
    });
    expect(result.exercises[1]).not.toHaveProperty("options");
    expect(JSON.stringify(result.exercises[1])).not.toContain('"pairs"');
  });

  it("resumes a placement session instead of creating a duplicate", async () => {
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-user-1",
          userId: "user-1",
          language: "en",
        }),
      },
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "session-1",
          kind: "placement",
        }),
        create: vi.fn(),
      },
    };
    const service = new PlacementService(prisma as never, context(prisma));

    const result = await service.startPlacement("user-1", {
      language: "en",
      idempotencyKey: "placement:onboarding",
    });

    expect(result).toMatchObject({ sessionId: "session-1", resumed: true });
    expect(prisma.learningSession.create).not.toHaveBeenCalled();
  });

  it.each([30, 36] as const)(
    "restores a legacy %i-question placement as a 30-question session",
    async (legacyCount) => {
      const seed = 12345;
      const legacyQuestions = legacyPlacementQuestionsFor(
        "en",
        "en",
        seed,
        legacyCount,
      );
      const prisma = {
        userCourse: {
          findUnique: vi.fn().mockResolvedValue({
            id: "course-user-1",
            userId: "user-1",
            language: "en",
          }),
        },
        learningSession: {
          findUnique: vi.fn().mockResolvedValue({
            id: "session-1",
            kind: "placement",
            result: {
              placementSeed: seed,
              questionIds: legacyQuestions.map((question) => question.id),
            },
          }),
          create: vi.fn(),
        },
      };
      const service = new PlacementService(prisma as never, context(prisma));

      const result = await service.startPlacement("user-1", {
        language: "en",
        interfaceLocale: "en",
        idempotencyKey: "placement:onboarding",
      });

      expect(result.questions).toHaveLength(PLACEMENT_QUESTION_COUNT);
      expect(result.questions.map((question) => question.id)).toEqual(
        legacyQuestions
          .slice(0, PLACEMENT_QUESTION_COUNT)
          .map((question) => question.id),
      );
    },
  );

  it("does not resume a C1 exam through the placement endpoint", async () => {
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-user-1",
          userId: "user-1",
          language: "en",
        }),
      },
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "exam-1",
          kind: "placement",
          result: { examKind: "c1" },
        }),
        create: vi.fn(),
      },
    };
    const service = new PlacementService(prisma as never, context(prisma));

    await expect(
      service.startPlacement("user-1", {
        language: "en",
        idempotencyKey: "shared:attempt:key",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.learningSession.create).not.toHaveBeenCalled();
  });

  it("does not submit a C1 exam through the placement endpoint", async () => {
    const transaction = vi.fn();
    const prisma = {
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "exam-1",
          kind: "placement",
          status: "active",
          result: { examKind: "c1" },
          userCourse: {
            userId: "user-1",
            language: "en",
            currentLevel: "B2",
          },
        }),
      },
      $transaction: transaction,
    };
    const service = new PlacementService(prisma as never, context(prisma));

    await expect(
      service.submitPlacement("user-1", "exam-1", { answers: [] }),
    ).rejects.toMatchObject({
      response: { code: "PLACEMENT_SESSION_NOT_FOUND" },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("resumes the active lesson instead of resetting its progress", async () => {
    const revision = {
      id: "revision-1",
      title: "Lesson",
      summary: null,
      estimatedMinutes: 10,
      exercises: [
        {
          id: "exercise-1",
          level: "A1",
          type: "single_choice",
          prompt: "Choose one.",
          instructions: null,
          options: [{ id: "a", text: "Yes" }],
          answer: { correct: "a" },
          explanation: null,
          mediaAssetId: null,
          position: 1,
        },
      ],
    };
    const lesson = {
      id: "lesson-1",
      slug: "polite-requests",
      premium: false,
      module: {
        slug: "foundation",
        course: {
          id: "course-1",
          slug: "english-a1",
          language: "en",
          level: "A1",
          category: "general",
        },
      },
      publishedRevision: { ...revision, status: "published" },
    };
    const prisma = {
      exerciseTutorHint: {
        findMany: vi.fn().mockResolvedValue([
          {
            exerciseId: "exercise-1",
            hint: "Sprawdź znaczenie zdania przed wyborem.",
            focus: "meaning",
          },
        ]),
      },
      lesson: { findFirst: vi.fn().mockResolvedValue(lesson) },
      learningSession: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue({
          id: "active-session",
          attempts: [],
          contentRevision: revision,
        }),
        create: vi.fn(),
      },
      translation: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const learningContext = {
      userCourse: vi
        .fn()
        .mockResolvedValue({ id: "user-course-1", currentLevel: "A1" }),
    };
    const service = lessonService(prisma, learningContext);

    const result = await service.startLesson(
      "user-1",
      "english-a1",
      "polite-requests",
      { interfaceLocale: "en", idempotencyKey: "lesson:new-intent" },
    );

    expect(result).toMatchObject({
      sessionId: "active-session",
      resumed: true,
      hints: [
        {
          exerciseId: "exercise-1",
          hint: "Sprawdź znaczenie zdania przed wyborem.",
          focus: "meaning",
          dynamic: true,
        },
      ],
    });
    expect(prisma.learningSession.create).not.toHaveBeenCalled();
  });

  it("does not allow a learner to bypass lesson level gating", async () => {
    const prisma = {
      lesson: {
        findFirst: vi.fn().mockResolvedValue({
          id: "lesson-b2",
          slug: "negotiation-b2",
          premium: false,
          module: {
            slug: "b2-professional-english",
            course: {
              id: "course-b2",
              slug: "english-general-b2",
              language: "en",
              level: "B2",
              category: "general",
            },
          },
          publishedRevision: { id: "revision-b2", status: "published" },
        }),
      },
      learningSession: { findUnique: vi.fn(), findFirst: vi.fn() },
    };
    const learningContext = {
      userCourse: vi
        .fn()
        .mockResolvedValue({ id: "user-course-1", currentLevel: "A1" }),
    };
    const service = lessonService(prisma, learningContext);

    await expect(
      service.startLesson("user-1", "english-general-b2", "negotiation-b2", {
        interfaceLocale: "en",
        idempotencyKey: "lesson:bypass",
      }),
    ).rejects.toMatchObject({ response: { code: "LESSON_NOT_AVAILABLE" } });
    expect(prisma.learningSession.findUnique).not.toHaveBeenCalled();
  });

  it("returns a recorded exercise attempt for a retried request", async () => {
    const prisma = {
      exerciseTutorHint: { findUnique: vi.fn().mockResolvedValue(null) },
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "session-1",
          kind: "lesson",
          status: "active",
          userCourse: { userId: "user-1", currentLevel: "A1" },
          lesson: {
            id: "lesson-1",
            module: { course: { level: "A1", language: "en" } },
          },
          contentRevision: {
            exercises: [{ id: "exercise-1", level: "A1" }],
          },
        }),
      },
      exerciseAttempt: {
        findUnique: vi.fn().mockResolvedValue({
          id: "attempt-1",
          exerciseId: "exercise-1",
          requestHash: createHash("sha256")
            .update(JSON.stringify("a"))
            .digest("hex"),
          correct: true,
          score: 1,
          feedback: { explanation: "Correct." },
        }),
        create: vi.fn(),
      },
    };
    const service = lessonService(prisma, context(prisma));

    const result = await service.answer("user-1", "session-1", {
      exerciseId: "exercise-1",
      answer: "a",
      idempotencyKey: "answer:exercise-1:1",
    });

    expect(result.alreadyRecorded).toBe(true);
    expect(prisma.exerciseAttempt.create).not.toHaveBeenCalled();
  });

  it("returns Polish feedback with quoted English phrases", async () => {
    const exercise = {
      id: "exercise-1",
      level: "A1",
      type: "single_choice",
      prompt: 'What does "Certainly, one moment" mean?',
      options: [
        { id: "a", text: "They will bring it soon." },
        { id: "b", text: "They refuse to bring it." },
      ],
      answer: { correct: "a" },
      explanation: '"Certainly" confirms agreement.',
    };
    const transaction = {
      exerciseAttempt: {
        create: vi.fn().mockResolvedValue({ id: "attempt-1" }),
      },
      learningSession: { update: vi.fn() },
      lessonProgress: { update: vi.fn() },
      reviewItem: { upsert: vi.fn() },
    };
    const prisma = {
      exerciseTutorHint: { findUnique: vi.fn().mockResolvedValue(null) },
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "session-1",
          kind: "lesson",
          status: "active",
          currentExerciseId: "exercise-1",
          result: { interfaceLocale: "pl" },
          userCourseId: "user-course-1",
          userCourse: { userId: "user-1", currentLevel: "A1" },
          lesson: {
            id: "lesson-1",
            module: { course: { level: "A1", language: "en" } },
          },
          contentRevision: {
            title: "At a restaurant",
            exercises: [exercise],
          },
        }),
      },
      exerciseAttempt: { findUnique: vi.fn().mockResolvedValue(null) },
      translation: {
        findUnique: vi.fn().mockResolvedValue({
          value:
            '"Certainly" potwierdza zgodę, a "one moment" oznacza "chwileczkę".',
        }),
      },
      $transaction: vi.fn((callback: (client: typeof transaction) => unknown) =>
        callback(transaction),
      ),
    };
    const learningContext = { event: vi.fn() };
    const service = lessonService(prisma, learningContext);

    const result = await service.answer("user-1", "session-1", {
      exerciseId: "exercise-1",
      answer: "b",
      idempotencyKey: "answer:exercise-1:feedback",
    });

    expect(result.feedback.explanation).toBe(
      '"Certainly" potwierdza zgodę, a "one moment" oznacza "chwileczkę".',
    );
    expect(transaction.reviewItem.upsert).toHaveBeenCalledOnce();
    const reviewWrite = transaction.reviewItem.upsert.mock.calls[0]?.[0] as {
      update: { translation: string };
      create: { translation: string };
    };
    expect(reviewWrite.update.translation).toBe(result.feedback.explanation);
    expect(reviewWrite.create.translation).toBe(result.feedback.explanation);
  });

  it("explains and translates a gap answer from the lesson vocabulary", async () => {
    const prisma = {
      exercise: {
        findUnique: vi.fn().mockResolvedValue({
          prompt:
            "Budget ___ prevent us from hiring the whole team this quarter.",
          revision: {
            vocabularyLinks: [
              {
                vocabulary: {
                  id: "vocabulary-constraint",
                  term: "constraint",
                },
              },
            ],
          },
        }),
      },
      translation: {
        findUnique: vi.fn().mockResolvedValue({ value: "ograniczenia" }),
      },
    };
    const explanations = new ExerciseExplanationService(prisma as never);

    const explanation = await explanations.explain(
      "pl",
      "en",
      {
        id: "exercise-gap",
        type: "gap_fill",
        options: null,
        explanation: 'W lukę należy wpisać "constraints".',
      },
      ["constraints"],
    );

    expect(explanation).toContain("„constraints” oznacza „ograniczenia”");
    expect(explanation).toContain("pasuje znaczeniowo i gramatycznie");
    expect(explanation).toContain(
      "Budget constraints prevent us from hiring the whole team this quarter.",
    );
  });

  it("uses AI to assess and correct an open-ended typed answer", async () => {
    const exercise = {
      id: "exercise-typed",
      level: "B2",
      type: "typed_answer",
      prompt: "Express regret that user feedback was not requested earlier.",
      instructions: "Write the complete answer in English.",
      options: null,
      answer: {
        accepted: [
          "I wish we had asked users for feedback earlier.",
          "If only we had requested user feedback earlier.",
        ],
      },
      explanation: null,
    };
    const transaction = {
      exerciseAttempt: {
        create: vi.fn().mockResolvedValue({ id: "attempt-typed" }),
      },
      learningSession: { update: vi.fn() },
      lessonProgress: { update: vi.fn() },
      reviewItem: { upsert: vi.fn() },
    };
    const prisma = {
      exerciseTutorHint: { findUnique: vi.fn().mockResolvedValue(null) },
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "session-typed",
          kind: "lesson",
          status: "active",
          currentExerciseId: exercise.id,
          result: { interfaceLocale: "pl" },
          userCourseId: "user-course-1",
          userCourse: { userId: "user-1", currentLevel: "B2" },
          lesson: {
            id: "lesson-1",
            module: { course: { language: "en", level: "B2" } },
          },
          contentRevision: {
            title: "Conditions and regret",
            exercises: [exercise],
          },
        }),
      },
      exerciseAttempt: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn((callback: (client: typeof transaction) => unknown) =>
        callback(transaction),
      ),
    };
    const learningContext = { event: vi.fn() };
    const assessor = {
      assess: vi.fn().mockResolvedValue({
        servedBy: "groq",
        result: {
          verdict: "almost",
          suggestedAnswer:
            "I wish we had asked users for feedback earlier. What a pity.",
          explanation:
            "Intencja jest zrozumiała, ale żal dotyczący przeszłości wymaga konstrukcji „I wish” z past perfect.",
          usageTip:
            "Po „I wish” użyj past perfect, aby opisać niezrealizowane działanie z przeszłości.",
          examples: [
            "I wish we had consulted the support team sooner.",
            "If only we had collected customer comments before launch.",
          ],
          inputTokens: 80,
          outputTokens: 30,
        },
      }),
    };
    const service = lessonService(prisma, learningContext, { assessor });

    const result = await service.answer("user-1", "session-typed", {
      exerciseId: exercise.id,
      answer: "get a user feedback earlier? What a pity.",
      idempotencyKey: "answer:typed:ai",
    });

    expect(assessor.assess).toHaveBeenCalledWith(
      expect.objectContaining({
        language: "en",
        interfaceLocale: "pl",
        level: "B2",
        learnerAnswer: "get a user feedback earlier? What a pity.",
        acceptedAnswers: exercise.answer.accepted,
      }),
    );
    expect(result).toMatchObject({
      correct: false,
      score: 0.5,
      feedback: {
        dynamic: true,
        expected: [
          "I wish we had asked users for feedback earlier. What a pity.",
        ],
        explanation:
          "Intencja jest zrozumiała, ale żal dotyczący przeszłości wymaga konstrukcji „I wish” z past perfect.",
        usageTip:
          "Po „I wish” użyj past perfect, aby opisać niezrealizowane działanie z przeszłości.\n• I wish we had consulted the support team sooner.\n• If only we had collected customer comments before launch.",
      },
    });
    const reviewWrite = transaction.reviewItem.upsert.mock.calls[0]?.[0] as
      | { create: { explanation: string; usageTip: string } }
      | undefined;
    expect(reviewWrite?.create).toMatchObject({
      explanation:
        "Intencja jest zrozumiała, ale żal dotyczący przeszłości wymaga konstrukcji „I wish” z past perfect.",
      usageTip:
        "Po „I wish” użyj past perfect, aby opisać niezrealizowane działanie z przeszłości.\n• I wish we had consulted the support team sooner.\n• If only we had collected customer comments before launch.",
    });
  });

  it("keeps deterministic typed-answer feedback when AI is unavailable", async () => {
    const exercise = {
      id: "exercise-typed-fallback",
      level: "A1",
      type: "typed_answer",
      prompt: "Say hello.",
      instructions: "Write the complete answer in English.",
      options: null,
      answer: { accepted: ["Hello!"] },
      explanation: "Use a greeting.",
    };
    const transaction = {
      exerciseAttempt: {
        create: vi.fn().mockResolvedValue({ id: "attempt-fallback" }),
      },
      learningSession: { update: vi.fn() },
      lessonProgress: { update: vi.fn() },
      reviewItem: { upsert: vi.fn() },
    };
    const prisma = {
      exerciseTutorHint: {
        findUnique: vi.fn().mockResolvedValue({
          status: "ready",
          updatedAt: new Date("2020-01-01"),
        }),
      },
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "session-fallback",
          kind: "lesson",
          status: "active",
          currentExerciseId: exercise.id,
          result: { interfaceLocale: "en" },
          userCourseId: "user-course-1",
          userCourse: { userId: "user-1", currentLevel: "A1" },
          lesson: {
            id: "lesson-1",
            module: { course: { language: "en", level: "A1" } },
          },
          contentRevision: { title: "Greetings", exercises: [exercise] },
        }),
      },
      exerciseAttempt: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn((callback: (client: typeof transaction) => unknown) =>
        callback(transaction),
      ),
    };
    const assessor = {
      assess: vi.fn().mockRejectedValue(new Error("provider unavailable")),
    };
    const service = lessonService(prisma, { event: vi.fn() }, { assessor });

    const result = await service.answer("user-1", "session-fallback", {
      exerciseId: exercise.id,
      answer: "Hi there",
      idempotencyKey: "answer:typed:fallback",
    });

    expect(result.correct).toBe(false);
    expect(result.feedback).toMatchObject({
      explanation: "Use a greeting.",
      expected: ["Hello!"],
      assisted: true,
      assessment: { status: "needs_review", source: "unavailable" },
    });
  });

  it("does not let AI downgrade an exact reviewed typed answer", async () => {
    const exercise = {
      id: "exercise-typed-exact",
      level: "A1",
      type: "typed_answer",
      prompt: "Say hello.",
      instructions: "Write the complete answer in English.",
      options: null,
      answer: { accepted: ["Hello!"] },
      explanation: "This is a correct greeting.",
    };
    const transaction = {
      exerciseAttempt: {
        create: vi.fn().mockResolvedValue({ id: "attempt-exact" }),
      },
      learningSession: { update: vi.fn() },
      lessonProgress: { update: vi.fn() },
      reviewItem: { upsert: vi.fn() },
    };
    const prisma = {
      exerciseTutorHint: { findUnique: vi.fn().mockResolvedValue(null) },
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "session-exact",
          kind: "lesson",
          status: "active",
          currentExerciseId: exercise.id,
          result: { interfaceLocale: "en" },
          userCourseId: "user-course-1",
          userCourse: { userId: "user-1", currentLevel: "A1" },
          lesson: {
            id: "lesson-1",
            module: { course: { language: "en", level: "A1" } },
          },
          contentRevision: { title: "Greetings", exercises: [exercise] },
        }),
      },
      exerciseAttempt: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn((callback: (client: typeof transaction) => unknown) =>
        callback(transaction),
      ),
    };
    const assessor = {
      assess: vi.fn().mockResolvedValue({
        servedBy: "groq",
        result: {
          verdict: "incorrect",
          suggestedAnswer: "Hi!",
          explanation: "Use a different greeting.",
          usageTip: "Use a greeting that suits the time and situation.",
          examples: ["Good morning!", "Hey, nice to meet you!"],
          inputTokens: 20,
          outputTokens: 10,
        },
      }),
    };
    const service = lessonService(prisma, { event: vi.fn() }, { assessor });

    const result = await service.answer("user-1", "session-exact", {
      exerciseId: exercise.id,
      answer: "hello",
      idempotencyKey: "answer:typed:exact",
    });

    expect(assessor.assess).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      correct: true,
      score: 1,
      feedback: {
        explanation: "This is a correct greeting.",
        expected: ["Hello!"],
      },
    });
    expect(result.feedback.dynamic).toBeUndefined();
    expect(transaction.reviewItem.upsert).not.toHaveBeenCalled();
  });

  it("rejects a reused attempt key when the answer changed", async () => {
    const prisma = {
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "session-1",
          kind: "lesson",
          status: "active",
          userCourse: { userId: "user-1", currentLevel: "A1" },
          lesson: {
            id: "lesson-1",
            module: { course: { level: "A1", language: "en" } },
          },
          contentRevision: {
            exercises: [{ id: "exercise-1", level: "A1" }],
          },
        }),
      },
      exerciseAttempt: {
        findUnique: vi.fn().mockResolvedValue({
          id: "attempt-1",
          exerciseId: "exercise-1",
          requestHash: createHash("sha256")
            .update(JSON.stringify("a"))
            .digest("hex"),
          correct: true,
          score: 1,
          feedback: {},
        }),
      },
    };
    const service = lessonService(prisma, context(prisma));

    await expect(
      service.answer("user-1", "session-1", {
        exerciseId: "exercise-1",
        answer: "b",
        idempotencyKey: "answer:exercise-1:1",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("does not accept an exercise out of session order", async () => {
    const prisma = {
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "session-1",
          kind: "lesson",
          status: "active",
          currentExerciseId: "exercise-1",
          userCourse: { userId: "user-1", currentLevel: "A1" },
          lesson: {
            id: "lesson-1",
            module: { course: { level: "A1", language: "en" } },
          },
          contentRevision: {
            exercises: [{ id: "exercise-2", level: "A1" }],
          },
        }),
      },
      exerciseAttempt: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    const service = lessonService(prisma, context(prisma));

    await expect(
      service.answer("user-1", "session-1", {
        exerciseId: "exercise-2",
        answer: "a",
        idempotencyKey: "answer:exercise-2:1",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("stops an active A1 session after the learner moves to A2", async () => {
    const prisma = {
      learningSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: "session-a1",
          kind: "lesson",
          status: "active",
          currentExerciseId: "exercise-a1",
          userCourse: { userId: "user-1", currentLevel: "A2" },
          lesson: {
            id: "lesson-a1",
            module: { course: { level: "A1", language: "en" } },
          },
          contentRevision: {
            exercises: [{ id: "exercise-a1", level: "A1" }],
          },
        }),
      },
      exerciseAttempt: { findUnique: vi.fn() },
    };
    const service = lessonService(prisma, context(prisma));

    await expect(
      service.answer("user-1", "session-a1", {
        exerciseId: "exercise-a1",
        answer: "a",
        idempotencyKey: "answer:changed-level",
      }),
    ).rejects.toMatchObject({
      response: { code: "LEARNING_SESSION_NOT_FOUND" },
    });
    expect(prisma.exerciseAttempt.findUnique).not.toHaveBeenCalled();
  });

  it("uses an optimistic claim to prevent two ratings of one review", async () => {
    const item = {
      id: "review-1",
      userCourseId: "course-1",
      level: "A1",
      dueAt: new Date("2026-07-15T08:00:00Z"),
      intervalMinutes: 0,
      easeFactor: 2.5,
      repetitions: 0,
      lapses: 0,
      algorithmVersion: "srs-v1",
      userCourse: { userId: "user-1", currentLevel: "A1" },
    };
    const transaction = {
      $queryRaw: vi
        .fn()
        .mockResolvedValue([
          { id: "course-1", timezone: "UTC", currentLevel: "A1" },
        ]),
      reviewItem: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      reviewAttempt: { create: vi.fn() },
    };
    const prisma = {
      reviewItem: { findUnique: vi.fn().mockResolvedValue(item) },
      reviewAttempt: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn((callback: (value: typeof transaction) => unknown) =>
        callback(transaction),
      ),
    };
    const service = new ReviewService(
      prisma as never,
      context(prisma),
      new AnswerAssessmentService(),
    );

    await expect(
      service.review("user-1", item.id, {
        rating: "good",
        idempotencyKey: "review:1",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.reviewAttempt.create).not.toHaveBeenCalled();
  });
});

describe("placement retake gating", () => {
  const dashboardPrisma = (lessonsCompletedSincePlacement: number) => ({
    userCourse: {
      findUnique: vi.fn().mockResolvedValue({
        id: "course-user-1",
        currentLevel: "A2",
        placementCompletedAt: new Date("2026-01-01T00:00:00Z"),
      }),
    },
    reviewItem: { count: vi.fn().mockResolvedValue(0) },
    lessonProgress: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(lessonsCompletedSincePlacement),
    },
  });
  const courseStructure = { get: vi.fn().mockResolvedValue([]) };

  it("keeps the placement badge hidden below the retake threshold", async () => {
    const prisma = dashboardPrisma(3);
    const service = lessonService(prisma, context(prisma), { courseStructure });

    const dashboard = await service.dashboard("user-1", "en");

    expect(dashboard.placementCompleted).toBe(true);
  });

  it("re-shows the placement badge after 10 lessons completed since the last placement", async () => {
    const prisma = dashboardPrisma(10);
    const service = lessonService(prisma, context(prisma), { courseStructure });

    const dashboard = await service.dashboard("user-1", "en");

    expect(dashboard.placementCompleted).toBe(false);
  });
});
