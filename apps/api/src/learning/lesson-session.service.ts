import { Injectable, Optional } from "@nestjs/common";
import type {
  AnswerAssessmentMetadata,
  CourseLanguage,
  ExerciseAttemptResult,
  ExerciseType,
  InterfaceLocale,
  LearningDashboard,
  LearningSessionResponse,
} from "@shellty/api-contracts";

import type { TypedAnswerAssessmentResult } from "../ai/ai-answer-assessment";
import { moderateText } from "../ai/ai-provider";
import { BillingService } from "../billing/billing.service";
import { CourseStructureCache } from "../core/course-structure-cache";
import { PrismaService } from "../core/prisma.service";
import {
  idempotencyConflict,
  invalid,
  notFound,
  parseIdempotencyKey,
  parseLanguage,
  parseLocale,
  requireField,
} from "../core/request-input";
import { isRecord } from "../core/type-guards";
import { lockActivityCourse, recordMotivation } from "../growth/motivation";
import {
  learningCohort,
  LEARNING_EXPERIMENT_VERSION,
} from "../release/learning-evidence";
import { ReleaseService } from "../release/release.service";
import { AnswerAssessmentService } from "./answer-assessment.service";
import { orderingSentence, textValues } from "./exercise-content";
import { ExerciseExplanationService } from "./exercise-explanation.service";
import {
  gradeExercise,
  PLACEMENT_RETAKE_AFTER_LESSONS,
  type GradeResult,
} from "./learning-engine";
import {
  LearningContext,
  canonicalJson,
  requestHash,
} from "./learning-support";
import { LessonPresentationService } from "./lesson-presentation.service";
import {
  loadLessonSession,
  requireLessonSession,
  revisionAvailableAtLevel,
  sessionLocale,
} from "./lesson-session-access";
import { orderingParts } from "./ordering-parts";

type AttemptFeedback = ExerciseAttemptResult["feedback"];

type AnswerEvaluation = {
  grade: GradeResult;
  assessment: AnswerAssessmentMetadata;
  teaching?: TypedAnswerAssessmentResult;
};

type AnsweredExercise = {
  id: string;
  type: ExerciseType;
  prompt: string;
  instructions: string | null;
  options: unknown;
  answer: unknown;
  explanation: string | null;
};

const resumableSession = {
  attempts: { orderBy: { answeredAt: "asc" } },
  contentRevision: {
    include: { exercises: { orderBy: { position: "asc" } } },
  },
} as const;

const listeningPracticeMode = (answer: unknown): "reading" | "listening" => {
  const mode = isRecord(answer) ? answer["mode"] : undefined;
  if (mode !== undefined && mode !== "listening" && mode !== "reading")
    throw invalid("INVALID_PRACTICE_MODE", "Invalid listening practice mode.");
  return mode ?? "listening";
};

const submittedText = (answer: unknown): string => {
  const text = isRecord(answer) ? answer["text"] : answer;
  return typeof text === "string" ? text.trim() : "";
};

const sessionExperiment = (
  result: unknown,
): Pick<AttemptFeedback, "experiment"> => {
  const experiment = isRecord(result) ? result["experiment"] : undefined;
  return isRecord(experiment) &&
    (experiment["cohort"] === "control" || experiment["cohort"] === "pilot")
    ? { experiment: experiment as NonNullable<AttemptFeedback["experiment"]> }
    : {};
};

@Injectable()
export class LessonSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: LearningContext,
    private readonly billing: BillingService,
    private readonly courseStructure: CourseStructureCache,
    private readonly presentation: LessonPresentationService,
    private readonly explanations: ExerciseExplanationService,
    private readonly answerAssessment: AnswerAssessmentService,
    @Optional() private readonly release?: ReleaseService,
  ) {}

  async dashboard(
    userId: string,
    languageValue?: string,
    interfaceLocaleValue?: string,
  ): Promise<LearningDashboard> {
    const language = parseLanguage(languageValue);
    const interfaceLocale = parseLocale(interfaceLocaleValue ?? "en");
    const userCourse = await this.context.userCourse(userId, language);
    const [courses, dueReviews, progress, lessonsCompletedSincePlacement] =
      await Promise.all([
        this.courseStructure.get(
          language,
          userCourse.currentLevel,
          interfaceLocale,
        ),
        this.prisma.reviewItem.count({
          where: {
            userCourseId: userCourse.id,
            level: userCourse.currentLevel,
            dueAt: { lte: new Date() },
          },
        }),
        this.prisma.lessonProgress.findMany({
          where: { userCourseId: userCourse.id },
          select: {
            lessonId: true,
            status: true,
            bestScore: true,
            completedAt: true,
          },
        }),
        this.prisma.lessonProgress.count({
          where: {
            userCourseId: userCourse.id,
            status: "completed",
            ...(userCourse.placementCompletedAt
              ? { completedAt: { gt: userCourse.placementCompletedAt } }
              : {}),
          },
        }),
      ]);
    const progressByLesson = new Map(
      progress.map((row) => [row.lessonId, row]),
    );

    return {
      language,
      level: userCourse.currentLevel,
      placementCompleted:
        Boolean(userCourse.placementCompletedAt) &&
        lessonsCompletedSincePlacement < PLACEMENT_RETAKE_AFTER_LESSONS,
      c1ExamAvailable: language === "en" && userCourse.currentLevel === "B2",
      c1ExamPassed: language === "en" && userCourse.currentLevel === "C1",
      dueReviews,
      courses: courses
        .filter((course) => course.level === userCourse.currentLevel)
        .map((course) => ({
          slug: course.slug,
          title: course.title,
          level: course.level,
          category: course.category,
          modules: course.modules.map((module) => ({
            slug: module.slug,
            title: module.title,
            lessons: module.lessons.map((lesson) => {
              const learnerProgress = progressByLesson.get(lesson.id);
              return {
                slug: lesson.slug,
                title: lesson.title,
                estimatedMinutes: lesson.estimatedMinutes,
                status: learnerProgress?.completedAt
                  ? "completed"
                  : (learnerProgress?.status ?? "not_started"),
                bestScore: learnerProgress?.bestScore ?? 0,
              };
            }),
          })),
        })),
    };
  }

  async startLesson(
    userId: string,
    courseSlug: string,
    lessonSlug: string,
    input: {
      idempotencyKey?: string;
      interfaceLocale?: string;
      moduleSlug?: string;
    },
  ): Promise<LearningSessionResponse> {
    const idempotencyKey = parseIdempotencyKey(input.idempotencyKey);
    const interfaceLocale = parseLocale(input.interfaceLocale ?? "en");
    if (
      input.moduleSlug !== undefined &&
      (typeof input.moduleSlug !== "string" || !input.moduleSlug.trim())
    )
      throw invalid(
        "INVALID_MODULE_SLUG",
        "Module slug must be a non-empty string.",
      );
    const lesson = await this.prisma.lesson.findFirst({
      where: {
        slug: lessonSlug,
        status: "published",
        module: {
          status: "published",
          ...(input.moduleSlug ? { slug: input.moduleSlug } : {}),
          course: { slug: courseSlug, status: "published" },
        },
      },
      include: {
        module: { include: { course: true } },
        publishedRevision: {
          include: { exercises: { orderBy: { position: "asc" } } },
        },
      },
    });
    if (
      !lesson?.publishedRevision ||
      lesson.publishedRevision.status !== "published"
    )
      throw notFound("LESSON_NOT_FOUND", "Lesson not found.");
    const language = parseLanguage(lesson.module.course.language);
    const userCourse = await this.context.userCourse(userId, language);
    if (
      lesson.module.course.level !== userCourse.currentLevel ||
      !revisionAvailableAtLevel(
        lesson.publishedRevision.exercises,
        lesson.module.course.level,
      )
    )
      throw notFound("LESSON_NOT_AVAILABLE", "Lesson is not available yet.");
    if (lesson.premium) await this.billing.assertPremiumContentAllowed(userId);
    const pilot =
      this.release &&
      lesson.publishedRevision.exercises.some((exercise) =>
        exercise.skillKey?.startsWith("pilot-v1."),
      );
    if (pilot) await this.release.requireAvailable(userId, "learning_pilot");
    const previous = await this.prisma.learningSession.findUnique({
      where: {
        userCourseId_idempotencyKey: {
          userCourseId: userCourse.id,
          idempotencyKey,
        },
      },
      include: resumableSession,
    });
    if (previous) {
      if (
        previous.kind !== "lesson" ||
        previous.lessonId !== lesson.id ||
        !previous.contentRevision
      )
        throw idempotencyConflict();
      return this.resumeLesson(
        previous,
        lesson,
        previous.contentRevision,
        interfaceLocale,
      );
    }
    const active = await this.prisma.learningSession.findFirst({
      where: {
        userCourseId: userCourse.id,
        lessonId: lesson.id,
        kind: "lesson",
        status: "active",
      },
      orderBy: { lastActivityAt: "desc" },
      include: resumableSession,
    });
    if (active?.contentRevision)
      return this.resumeLesson(
        active,
        lesson,
        active.contentRevision,
        interfaceLocale,
      );
    const firstExercise = lesson.publishedRevision.exercises[0];
    const experiment = pilot
      ? await this.experimentAllocation(userCourse.id)
      : undefined;
    const session = await this.prisma.learningSession.create({
      data: {
        userCourseId: userCourse.id,
        lessonId: lesson.id,
        contentRevisionId: lesson.publishedRevision.id,
        kind: "lesson",
        idempotencyKey,
        currentExerciseId: firstExercise?.id,
        result: { interfaceLocale, ...(experiment ? { experiment } : {}) },
      },
      include: { attempts: true },
    });
    const progress = await this.prisma.lessonProgress.upsert({
      where: {
        userCourseId_lessonId: {
          userCourseId: userCourse.id,
          lessonId: lesson.id,
        },
      },
      update: { lastExerciseId: firstExercise?.id },
      create: {
        userCourseId: userCourse.id,
        lessonId: lesson.id,
        status: "in_progress",
        lastExerciseId: firstExercise?.id,
      },
      select: { status: true },
    });
    if (progress.status === "not_started") {
      await this.prisma.lessonProgress.updateMany({
        where: {
          userCourseId: userCourse.id,
          lessonId: lesson.id,
          status: "not_started",
          completedAt: null,
        },
        data: { status: "in_progress" },
      });
    }
    await this.context.event(
      userId,
      userCourse.id,
      lesson.module.course.id,
      "lesson_started",
      { lessonSlug, sessionId: session.id },
    );
    return this.presentation.present(
      session,
      lesson,
      lesson.publishedRevision,
      false,
      interfaceLocale,
    );
  }

  async answer(
    userId: string,
    sessionId: string,
    input: {
      exerciseId?: string;
      answer?: unknown;
      idempotencyKey?: string;
    },
  ): Promise<ExerciseAttemptResult> {
    const submittedAt = new Date();
    const exerciseId = requireField(input.exerciseId, "exerciseId");
    const idempotencyKey = parseIdempotencyKey(input.idempotencyKey);
    const answerHash = requestHash(input.answer);
    if (canonicalJson(input.answer).length > 10_000)
      throw invalid("ANSWER_TOO_LARGE", "Answer payload is too large.");
    const { session, lesson, revision } = await loadLessonSession(
      this.prisma,
      userId,
      sessionId,
    );
    const previous = await this.prisma.exerciseAttempt.findUnique({
      where: { sessionId_idempotencyKey: { sessionId, idempotencyKey } },
    });
    const recordedResult = (
      recorded: NonNullable<typeof previous>,
    ): ExerciseAttemptResult => {
      if (
        recorded.exerciseId !== exerciseId ||
        recorded.requestHash !== answerHash
      )
        throw idempotencyConflict();
      return {
        attemptId: recorded.id,
        exerciseId: recorded.exerciseId,
        correct: recorded.correct,
        score: recorded.score,
        feedback: isRecord(recorded.feedback) ? recorded.feedback : {},
        alreadyRecorded: true,
      };
    };
    if (previous) return recordedResult(previous);
    if (session.status !== "active")
      throw invalid("SESSION_COMPLETED", "Session is already completed.");
    if (session.currentExerciseId !== exerciseId)
      throw invalid(
        "EXERCISE_OUT_OF_ORDER",
        "Complete the current exercise before continuing.",
      );
    const exercise = revision.exercises.find(
      (candidate) => candidate.id === exerciseId,
    );
    if (!exercise)
      throw invalid("EXERCISE_NOT_IN_SESSION", "Exercise is not in session.");
    // Capture help before assessment starts. A hint that completes while the
    // answer is being graded did not assist this submitted answer.
    const tutorHint = await this.prisma.exerciseTutorHint.findUnique({
      where: { sessionId_exerciseId: { sessionId, exerciseId } },
      select: { status: true, updatedAt: true },
    });
    const practiceMode =
      exercise.type === "listening"
        ? listeningPracticeMode(input.answer)
        : undefined;
    const assisted =
      practiceMode === "reading" ||
      (tutorHint?.status === "ready" && tutorHint.updatedAt <= submittedAt);
    const { course } = lesson.module;
    const interfaceLocale = sessionLocale(session.result);
    const evaluation = await this.evaluateAnswer(
      exercise,
      input.answer,
      { level: course.level, language: parseLanguage(course.language) },
      interfaceLocale,
    );
    const { grade, teaching } = evaluation;
    const explanation =
      teaching?.explanation ??
      (await this.explanations.explain(
        interfaceLocale,
        parseLanguage(course.language),
        exercise,
        grade.expected,
      ));
    const storedExplanation = explanation ?? exercise.explanation ?? null;
    const usageTip = teaching
      ? `${teaching.usageTip}\n• ${teaching.examples[0]}\n• ${teaching.examples[1]}`
      : undefined;
    const practice = practiceMode
      ? {
          practiceMode,
          listeningVerified: practiceMode === "listening" && grade.correct,
        }
      : {};
    const feedback: AttemptFeedback = {
      ...sessionExperiment(session.result),
      assessment: evaluation.assessment,
      ...(explanation ? { explanation } : {}),
      ...(usageTip ? { usageTip } : {}),
      ...(exercise.type === "ordering"
        ? await this.orderingFeedback(exercise, interfaceLocale)
        : {}),
      expected: grade.expected,
      ...(teaching ? { dynamic: true } : {}),
      ...(assisted ? { assisted: true } : {}),
      ...practice,
    };
    const nextExercise =
      revision.exercises[revision.exercises.indexOf(exercise) + 1];
    const saveAttempt = () =>
      this.prisma.$transaction(async (transaction) => {
        const created = await transaction.exerciseAttempt.create({
          data: {
            sessionId,
            exerciseId,
            idempotencyKey,
            requestHash: answerHash,
            answer: (input.answer ?? null) as never,
            correct: grade.correct,
            score: grade.score,
            feedback: feedback as never,
            answeredAt: submittedAt,
          },
        });
        await transaction.learningSession.update({
          where: { id: sessionId },
          data: {
            lastActivityAt: new Date(),
            currentExerciseId: nextExercise?.id,
            totalCount: { increment: 1 },
            ...(grade.correct ? { correctCount: { increment: 1 } } : {}),
          },
        });
        await transaction.lessonProgress.update({
          where: {
            userCourseId_lessonId: {
              userCourseId: session.userCourseId,
              lessonId: lesson.id,
            },
          },
          data: { lastExerciseId: nextExercise?.id ?? exerciseId },
        });
        if (!grade.correct && evaluation.assessment.status !== "needs_review")
          await transaction.reviewItem.upsert({
            where: {
              userCourseId_sourceKey: {
                userCourseId: session.userCourseId,
                sourceKey: `exercise:${exercise.id}`,
              },
            },
            update: {
              exerciseId: exercise.id,
              level: lesson.module.course.level,
              sourceText: exercise.prompt,
              translation: storedExplanation,
              explanation: storedExplanation,
              ...(usageTip ? { usageTip } : {}),
              context: revision.title,
              dueAt: new Date(),
              scheduleRevision: { increment: 1 },
            },
            create: {
              userCourseId: session.userCourseId,
              exerciseId: exercise.id,
              level: lesson.module.course.level,
              sourceKey: `exercise:${exercise.id}`,
              sourceText: exercise.prompt,
              translation: storedExplanation,
              explanation: storedExplanation,
              usageTip: usageTip ?? null,
              context: revision.title,
            },
          });
        return created;
      });
    let attempt: Awaited<ReturnType<typeof saveAttempt>>;
    try {
      attempt = await saveAttempt();
    } catch (error) {
      const winner = await this.prisma.exerciseAttempt.findUnique({
        where: { sessionId_idempotencyKey: { sessionId, idempotencyKey } },
      });
      if (winner) return recordedResult(winner);
      throw error;
    }
    await this.context.event(
      userId,
      session.userCourseId,
      null,
      "exercise_answered",
      {
        exerciseId,
        correct: grade.correct,
        score: grade.score,
        assisted,
        assessment: evaluation.assessment,
        independentlyCorrect: grade.correct && !assisted,
        exerciseType: exercise.type,
        contentRevisionId: revision.id,
        answerLanguage: evaluation.assessment.answerLanguage,
        ...practice,
      },
    );
    return {
      attemptId: attempt.id,
      exerciseId,
      correct: grade.correct,
      score: grade.score,
      feedback,
      alreadyRecorded: false,
    };
  }

  async completeLesson(userId: string, sessionId: string) {
    const record = await this.prisma.learningSession.findUnique({
      where: { id: sessionId },
      include: {
        userCourse: true,
        attempts: true,
        lesson: {
          include: {
            module: { include: { course: true } },
          },
        },
        contentRevision: {
          include: {
            exercises: {
              select: { id: true, level: true, prompt: true, type: true },
            },
            vocabularyLinks: { include: { vocabulary: true } },
          },
        },
      },
    });
    const { session, lesson, revision } = requireLessonSession(record, userId);
    const total = session.attempts.length;
    const graded = session.attempts.filter((attempt) => {
      const feedback = isRecord(attempt.feedback) ? attempt.feedback : {};
      return (
        !isRecord(feedback["assessment"]) ||
        feedback["assessment"]["status"] !== "needs_review"
      );
    });
    const correct = graded.filter((attempt) => attempt.correct).length;
    const score = graded.length ? correct / graded.length : 0;
    const unresolvedCount = total - graded.length;
    const independentlyCorrect = graded.filter(
      (attempt) =>
        attempt.correct &&
        (!isRecord(attempt.feedback) || attempt.feedback["assisted"] !== true),
    ).length;
    if (session.status === "abandoned")
      throw invalid("SESSION_ABANDONED", "Session was abandoned.");
    const exerciseCount = await this.prisma.exercise.count({
      where: { revisionId: revision.id },
    });
    if (session.status === "active" && total !== exerciseCount)
      throw invalid(
        "LESSON_INCOMPLETE",
        "Complete every exercise before finishing the lesson.",
      );
    if (session.status !== "completed") {
      const completedAt = new Date();
      const transitioned = await this.prisma.$transaction(
        async (transaction) => {
          const course = await lockActivityCourse(
            transaction,
            session.userCourseId,
          );
          if (course.currentLevel !== lesson.module.course.level)
            throw notFound("LEARNING_SESSION_NOT_FOUND", "Session not found.");
          const completed = await transaction.learningSession.updateMany({
            where: { id: sessionId, status: "active" },
            data: {
              status: "completed",
              completedAt,
              lastActivityAt: completedAt,
              result: {
                ...(isRecord(session.result) ? session.result : {}),
                score,
                correct,
                total,
                unresolvedCount,
                independentlyCorrect,
                policyVersion: "answer-v2",
              },
            },
          });
          if (completed.count !== 1) return false;
          const progressKey = {
            userCourseId: course.id,
            lessonId: lesson.id,
          };
          const previous = await transaction.lessonProgress.findUnique({
            where: { userCourseId_lessonId: progressKey },
            select: { status: true, completedAt: true },
          });
          await transaction.lessonProgress.upsert({
            where: {
              userCourseId_lessonId: progressKey,
            },
            update: {
              status: "completed",
              attempts: { increment: 1 },
              completedAt,
            },
            create: {
              userCourseId: session.userCourseId,
              lessonId: lesson.id,
              status: "completed",
              attempts: 1,
              bestScore: score,
              completedAt,
            },
          });
          await transaction.$executeRaw`
          UPDATE "lesson_progress"
          SET "best_score" = GREATEST("best_score", ${score})
          WHERE "user_course_id" = ${session.userCourseId}::uuid
            AND "lesson_id" = ${lesson.id}::uuid
        `;
          if (revision.vocabularyLinks.length > 0)
            // A session is bound to one frozen contentRevisionId, so the
            // vocabulary text captured here can't drift across repeated
            // completions of the same session — a single batched insert
            // that skips rows already in the review queue is sufficient,
            // no per-word round trip needed.
            await transaction.reviewItem.createMany({
              data: revision.vocabularyLinks.map(({ vocabulary }) => ({
                userCourseId: session.userCourseId,
                level: lesson.module.course.level,
                vocabularyId: vocabulary.id,
                sourceKey: `vocabulary:${vocabulary.id}`,
                sourceText: vocabulary.term,
                translation: vocabulary.definition,
                context: revision.title,
              })),
              skipDuplicates: true,
            });
          await recordMotivation(
            transaction,
            course,
            {
              kind: "lesson",
              id: sessionId,
              lessonId: lesson.id,
              first: !previous?.completedAt && previous?.status !== "completed",
            },
            completedAt,
          );
          return true;
        },
      );
      if (transitioned) {
        await this.context.event(
          userId,
          session.userCourseId,
          lesson.module.course.id,
          "lesson_completed",
          { lessonId: lesson.id, score },
        );
      }
    }
    const [dueReviews, reward] = await Promise.all([
      this.prisma.reviewItem.count({
        where: {
          userCourseId: session.userCourseId,
          level: lesson.module.course.level,
          dueAt: { lte: new Date() },
        },
      }),
      this.prisma.rewardLedger.findFirst({
        where: { userCourseId: session.userCourseId, activityId: sessionId },
        select: { xp: true },
      }),
    ]);
    return {
      sessionId,
      score,
      correct,
      total,
      dueReviews,
      unresolvedCount,
      independentlyCorrect,
      ...(reward ? { xpEarned: reward.xp } : {}),
      corrections: graded
        .filter((attempt) => !attempt.correct)
        .slice(0, 3)
        .map((attempt) => {
          const exercise = revision.exercises.find(
            (item) => item.id === attempt.exerciseId,
          );
          const feedback = isRecord(attempt.feedback) ? attempt.feedback : {};
          return {
            attemptId: attempt.id,
            prompt: exercise?.prompt ?? revision.title,
            explanation:
              typeof feedback.explanation === "string"
                ? feedback.explanation
                : "",
            canCorrect:
              exercise?.type === "typed_answer" ||
              exercise?.type === "gap_fill",
          };
        }),
    };
  }

  private async resumeLesson(
    session: Parameters<LessonPresentationService["present"]>[0],
    lesson: Parameters<LessonPresentationService["present"]>[1],
    revision: Parameters<LessonPresentationService["present"]>[2] & {
      exercises: Array<{ level: string }>;
    },
    requestedLocale: InterfaceLocale,
  ): Promise<LearningSessionResponse> {
    if (
      !revisionAvailableAtLevel(revision.exercises, lesson.module.course.level)
    )
      throw notFound("LESSON_NOT_AVAILABLE", "Lesson is not available yet.");
    return this.presentation.present(
      session,
      lesson,
      revision,
      true,
      sessionLocale(session.result, requestedLocale),
    );
  }

  private async experimentAllocation(
    userCourseId: string,
  ): Promise<AttemptFeedback["experiment"]> {
    await this.prisma.userCourse.updateMany({
      where: { id: userCourseId, learningExperimentVersion: null },
      data: {
        learningExperimentVersion: LEARNING_EXPERIMENT_VERSION,
        learningExperimentCohort: learningCohort(userCourseId),
      },
    });
    const allocation = await this.prisma.userCourse.findUnique({
      where: { id: userCourseId },
    });
    return allocation?.learningExperimentVersion ===
      LEARNING_EXPERIMENT_VERSION &&
      (allocation.learningExperimentCohort === "control" ||
        allocation.learningExperimentCohort === "pilot")
      ? {
          version: LEARNING_EXPERIMENT_VERSION,
          cohort: allocation.learningExperimentCohort,
        }
      : undefined;
  }

  private async evaluateAnswer(
    exercise: AnsweredExercise,
    answer: unknown,
    course: { level: string; language: CourseLanguage },
    interfaceLocale: InterfaceLocale,
  ): Promise<AnswerEvaluation> {
    const gradingAnswer =
      exercise.type === "ordering"
        ? {
            correct: orderingParts(
              exercise.options,
              exercise.answer,
              undefined,
              course.language,
            ).map((part) => part.id),
          }
        : exercise.answer;
    const grade = gradeExercise(exercise.type, gradingAnswer, answer);
    if (exercise.type !== "typed_answer" && exercise.type !== "gap_fill")
      return {
        grade,
        assessment: {
          status: "graded",
          source: "reference",
          policyVersion: "answer-v2",
          rubricVersion: "reference-v1",
          answerLanguage: course.language,
        },
      };
    const learnerAnswer = submittedText(answer);
    if (
      !learnerAnswer ||
      learnerAnswer.length > 1200 ||
      !moderateText(learnerAnswer).allowed
    )
      throw invalid(
        "INVALID_ANSWER",
        "Answer must be valid text of at most 1200 characters.",
      );
    const outcome = await this.answerAssessment.assess({
      exerciseType: exercise.type,
      answerLanguage: course.language,
      interfaceLocale,
      level: course.level,
      prompt: exercise.prompt,
      ...(exercise.instructions ? { instructions: exercise.instructions } : {}),
      acceptedAnswers: textValues(grade.expected),
      learnerAnswer,
    });
    return {
      grade: {
        correct: outcome.correct,
        score: outcome.score,
        expected: outcome.expected,
      },
      assessment: outcome.metadata,
      ...(outcome.teaching ? { teaching: outcome.teaching } : {}),
    };
  }

  private async orderingFeedback(
    exercise: AnsweredExercise,
    interfaceLocale: InterfaceLocale,
  ): Promise<Pick<AttemptFeedback, "answerTranslation" | "expectedText">> {
    const expectedText = orderingSentence(exercise.options, exercise.answer);
    const answerTranslation = await this.explanations.orderingAnswerTranslation(
      exercise.id,
      expectedText,
      interfaceLocale,
    );
    return {
      ...(answerTranslation ? { answerTranslation } : {}),
      expectedText,
    };
  }
}
