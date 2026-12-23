import { Injectable } from "@nestjs/common";
import type { ExerciseCorrectionResult } from "@shellty/api-contracts";
import { moderateText } from "../ai/ai-provider";
import { PrismaService } from "../core/prisma.service";
import {
  idempotencyConflict,
  invalid,
  notFound,
  parseIdempotencyKey,
  parseLanguage,
  parseLocale,
} from "../core/request-input";
import { isRecord } from "../core/type-guards";
import { AnswerAssessmentService } from "./answer-assessment.service";
import { acceptedAnswers } from "./exercise-content";
import { requestHash } from "./learning-support";

const recordedCorrection = (saved: {
  id: string;
  result: unknown;
}): ExerciseCorrectionResult => ({
  ...(saved.result as Omit<ExerciseCorrectionResult, "id" | "alreadyRecorded">),
  id: saved.id,
  alreadyRecorded: true,
});

@Injectable()
export class PracticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly answerAssessment: AnswerAssessmentService,
  ) {}

  async saved(userId: string, originalAttemptId: string) {
    const original = await this.prisma.exerciseAttempt.findUnique({
      where: { id: originalAttemptId },
      include: { session: { include: { userCourse: true } } },
    });
    if (!original || original.session.userCourse.userId !== userId)
      throw notFound("ATTEMPT_NOT_FOUND", "Attempt not found.");
    const saved = await this.prisma.exerciseCorrection.findUnique({
      where: { originalAttemptId },
    });
    return saved ? recordedCorrection(saved) : null;
  }

  async correct(
    userId: string,
    originalAttemptId: string,
    input: { answer?: string; idempotencyKey?: string },
  ): Promise<ExerciseCorrectionResult> {
    const key = parseIdempotencyKey(input.idempotencyKey);
    const answer =
      typeof input.answer === "string" ? input.answer.trim() : undefined;
    if (!answer || answer.length > 1200 || !moderateText(answer).allowed)
      throw invalid("INVALID_ANSWER", "Invalid correction answer.");
    const original = await this.prisma.exerciseAttempt.findUnique({
      where: { id: originalAttemptId },
      include: { exercise: true, session: { include: { userCourse: true } } },
    });
    if (!original || original.session.userCourse.userId !== userId)
      throw notFound("ATTEMPT_NOT_FOUND", "Attempt not found.");
    if (
      original.exercise.type !== "typed_answer" &&
      original.exercise.type !== "gap_fill"
    )
      throw invalid(
        "INVALID_CORRECTION_MODE",
        "This attempt does not support a text correction.",
      );
    if (original.correct)
      throw invalid(
        "CORRECTION_NOT_REQUIRED",
        "This first attempt is already correct.",
      );
    const hash = requestHash({ answer });
    const replay = (saved: {
      id: string;
      requestHash: string;
      idempotencyKey: string;
      result: unknown;
    }): ExerciseCorrectionResult => {
      if (saved.requestHash !== hash || saved.idempotencyKey !== key)
        throw idempotencyConflict();
      return recordedCorrection(saved);
    };
    const previous = await this.prisma.exerciseCorrection.findUnique({
      where: { originalAttemptId },
    });
    if (previous) return replay(previous);
    const sessionResult = isRecord(original.session.result)
      ? original.session.result
      : {};
    const assessed = await this.answerAssessment.assess({
      exerciseType: original.exercise.type,
      answerLanguage: parseLanguage(original.session.userCourse.language),
      interfaceLocale: parseLocale(
        typeof sessionResult["interfaceLocale"] === "string"
          ? sessionResult["interfaceLocale"]
          : "en",
      ),
      level: original.exercise.level,
      prompt: original.exercise.prompt,
      ...(original.exercise.instructions
        ? { instructions: original.exercise.instructions }
        : {}),
      acceptedAnswers: acceptedAnswers(original.exercise.answer),
      learnerAnswer: answer,
    });
    const result = {
      originalAttemptId,
      attemptOrdinal: 2 as const,
      correct: assessed.correct,
      score: assessed.score,
      assessment: assessed.metadata,
      assisted: true as const,
    };
    try {
      const saved = await this.prisma.exerciseCorrection.create({
        data: {
          originalAttemptId,
          idempotencyKey: key,
          requestHash: hash,
          answer,
          result: result as never,
        },
      });
      return { ...result, id: saved.id, alreadyRecorded: false };
    } catch (error) {
      const winner = await this.prisma.exerciseCorrection.findUnique({
        where: { originalAttemptId },
      });
      if (winner) return replay(winner);
      throw error;
    }
  }
}
