import {
  ConflictException,
  Inject,
  Injectable,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { ExerciseTutorHintResult } from "@shellty/api-contracts";

import {
  EXERCISE_TUTOR_AI_PROVIDER,
  ExerciseTutorUnavailableError,
  type CompositeExerciseTutor,
  type ExerciseTutorHintRequest,
} from "../ai/ai-exercise-tutor";
import { moderateText } from "../ai/ai-provider";
import { estimatedTokenCostUsd } from "../ai/ai-cost";
import { BillingService } from "../billing/billing.service";
import { PrismaService } from "../core/prisma.service";
import { invalid, notFound, parseLanguage } from "../core/request-input";
import { hasPrismaCode } from "../core/type-guards";
import { acceptedAnswers } from "./exercise-content";
import {
  exerciseHintResult,
  fallbackExerciseHint,
  hintRevealsReferenceAnswer,
} from "./exercise-hint-engine";
import { LearningContext } from "./learning-support";
import { loadLessonSession, sessionLocale } from "./lesson-session-access";

const TUTOR_HINT_RESERVATION_TTL_MS = 2 * 60 * 1000;

const tutorInProgress = () =>
  new ConflictException({
    code: "EXERCISE_TUTOR_IN_PROGRESS",
    message: "A tutor hint is already being prepared.",
  });

const tutorUnavailable = () =>
  invalid(
    "EXERCISE_TUTOR_UNAVAILABLE",
    "Tutor hints are not available for this exercise.",
  );

@Injectable()
export class ExerciseHintService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: LearningContext,
    private readonly billing: BillingService,
    @Optional()
    @Inject(EXERCISE_TUTOR_AI_PROVIDER)
    private readonly exerciseTutor?: CompositeExerciseTutor | null,
  ) {}

  async exerciseHint(
    userId: string,
    sessionId: string,
    exerciseId: string,
    learnerDraft?: string,
  ): Promise<ExerciseTutorHintResult> {
    const draft = learnerDraft?.trim() ?? "";
    if (draft.length > 1_200)
      throw invalid("ANSWER_TOO_LARGE", "Answer draft is too large.");
    if (draft && !moderateText(draft).allowed)
      throw invalid("ANSWER_REJECTED", "Answer draft could not be processed.");

    const { session, lesson, revision } = await loadLessonSession(
      this.prisma,
      userId,
      sessionId,
    );
    if (session.status !== "active" || session.currentExerciseId !== exerciseId)
      throw notFound("LEARNING_SESSION_NOT_FOUND", "Session not found.");
    const exercise = revision.exercises.find(
      (candidate) => candidate.id === exerciseId,
    );
    if (
      !exercise ||
      (exercise.type !== "typed_answer" && exercise.type !== "gap_fill")
    )
      throw tutorUnavailable();
    const referenceAnswers = acceptedAnswers(exercise.answer);
    if (referenceAnswers.length === 0) throw tutorUnavailable();

    const stored = await this.reserve(userId, sessionId, exerciseId);
    if (stored) return stored;

    const { course } = lesson.module;
    const request: ExerciseTutorHintRequest = {
      exerciseType: exercise.type,
      language: parseLanguage(course.language),
      interfaceLocale: sessionLocale(session.result),
      level: course.level,
      prompt: exercise.prompt,
      ...(exercise.instructions ? { instructions: exercise.instructions } : {}),
      referenceAnswers,
      ...(draft ? { learnerDraft: draft } : {}),
    };
    try {
      await this.billing.assertWithinAiMessageLimit(userId, true);
      const { result, servedBy, servedModel } = await this.generate(request);
      const { hint, focus, inputTokens, outputTokens } = result;
      const estimatedCostUsd = estimatedTokenCostUsd(inputTokens, outputTokens);
      await this.prisma.exerciseTutorHint.update({
        where: { sessionId_exerciseId: { sessionId, exerciseId } },
        data: {
          status: "ready",
          hint,
          focus,
          provider: servedBy,
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      });
      await this.context.event(
        userId,
        session.userCourse.id,
        course.id,
        "exercise_hint_requested",
        {
          sessionId,
          exerciseId,
          exerciseType: exercise.type,
          focus,
          servedBy,
          servedModel,
          inputTokens,
          outputTokens,
          estimatedCostUsd,
        },
      );
      return { exerciseId, hint, focus, dynamic: true };
    } catch (error) {
      const unavailable = error instanceof ExerciseTutorUnavailableError;
      const fallback = unavailable
        ? await this.storeFallback(sessionId, exerciseId, request)
        : undefined;
      if (fallback) return fallback;
      await this.prisma.exerciseTutorHint.deleteMany({
        where: { sessionId, exerciseId, status: "pending" },
      });
      throw unavailable
        ? new ServiceUnavailableException({
            code: "EXERCISE_TUTOR_TEMPORARILY_UNAVAILABLE",
            message: "AI exercise tutor is temporarily unavailable.",
          })
        : error;
    }
  }

  private async reserve(
    userId: string,
    sessionId: string,
    exerciseId: string,
  ): Promise<ExerciseTutorHintResult | undefined> {
    const existing = await this.prisma.exerciseTutorHint.findUnique({
      where: { sessionId_exerciseId: { sessionId, exerciseId } },
    });
    if (existing) {
      const ready =
        existing.status === "ready" && exerciseHintResult(exerciseId, existing);
      if (ready) return ready;
      const staleBefore = new Date(Date.now() - TUTOR_HINT_RESERVATION_TTL_MS);
      if (existing.status !== "pending" || existing.updatedAt >= staleBefore)
        throw tutorInProgress();
      const released = await this.prisma.exerciseTutorHint.deleteMany({
        where: {
          id: existing.id,
          status: "pending",
          updatedAt: { lt: staleBefore },
        },
      });
      if (released.count !== 1) throw tutorInProgress();
    }
    try {
      await this.prisma.exerciseTutorHint.create({
        data: { userId, sessionId, exerciseId },
      });
      return undefined;
    } catch (error) {
      if (!hasPrismaCode(error, "P2002")) throw error;
      const duplicate = await this.prisma.exerciseTutorHint.findUnique({
        where: { sessionId_exerciseId: { sessionId, exerciseId } },
      });
      const ready =
        duplicate?.status === "ready" &&
        exerciseHintResult(exerciseId, duplicate);
      if (ready) return ready;
      throw tutorInProgress();
    }
  }

  private async generate(request: ExerciseTutorHintRequest) {
    if (!this.exerciseTutor || !(await this.billing.withinDailyAiBudget()))
      throw new ExerciseTutorUnavailableError([]);
    const outcome = await this.exerciseTutor.hint(request);
    const hint = outcome.result.hint.trim();
    if (
      !moderateText(hint).allowed ||
      hintRevealsReferenceAnswer(hint, request.referenceAnswers)
    )
      throw new ExerciseTutorUnavailableError([
        {
          provider: outcome.servedBy,
          model: outcome.servedModel,
          reason: "unsafe_hint",
        },
      ]);
    return { ...outcome, result: { ...outcome.result, hint } };
  }

  private async storeFallback(
    sessionId: string,
    exerciseId: string,
    request: ExerciseTutorHintRequest,
  ): Promise<ExerciseTutorHintResult | undefined> {
    const hint = fallbackExerciseHint(
      request.interfaceLocale,
      request.exerciseType,
    );
    if (hintRevealsReferenceAnswer(hint, request.referenceAnswers))
      return undefined;
    const focus = request.exerciseType === "gap_fill" ? "grammar" : "meaning";
    await this.prisma.exerciseTutorHint.update({
      where: { sessionId_exerciseId: { sessionId, exerciseId } },
      data: { status: "ready", hint, focus, provider: "local" },
    });
    return { exerciseId, hint, focus, dynamic: false };
  }
}
