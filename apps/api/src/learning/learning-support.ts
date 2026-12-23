import { createHash } from "node:crypto";

import { Injectable } from "@nestjs/common";
import type {
  CourseLanguage,
  InterfaceLocale,
  ReviewQueueItem,
  ReviewRating,
} from "@shellty/api-contracts";

import { AppLogger } from "../core/app-logger";
import { PrismaService } from "../core/prisma.service";
import { isRecord } from "../core/type-guards";
import { requireUserCourse } from "../core/user-course";
import { scheduleReview } from "./learning-engine";

const reviewRatings: ReviewRating[] = ["again", "hard", "good", "easy"];

const reviewDisplayText = (sourceText: string): string =>
  sourceText.replace(
    /^\s*(?:(?:complete the gap|uzupełnij lukę|เติมคำในช่องว่าง)|(?:listen|odsłuchaj|ฟัง)|(?:write in english|napisz po angielsku|เขียนเป็นภาษาอังกฤษ))\s*:\s*/iu,
    "",
  );

export const canonicalJson = (value: unknown): string => {
  if (Array.isArray(value))
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  if (isRecord(value))
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  return JSON.stringify(value ?? null) ?? "null";
};

export const requestHash = (value: unknown): string =>
  createHash("sha256").update(canonicalJson(value)).digest("hex");

export const toReviewQueueItem = (
  item: {
    id: string;
    sourceText: string;
    translation: string | null;
    context: string | null;
    intervalMinutes?: number;
    easeFactor?: number;
    dueAt: Date;
    repetitions: number;
    scheduleRevision?: number;
    lapses?: number;
  },
  teaching?: Pick<ReviewQueueItem, "explanation" | "usageTip" | "answer">,
  locale: InterfaceLocale = "en",
): ReviewQueueItem => {
  const sourceText = reviewDisplayText(item.sourceText);
  return {
    id: item.id,
    scheduleRevision: item.scheduleRevision ?? 0,
    sourceText,
    translation: item.translation,
    context: item.context,
    explanation:
      teaching?.explanation ??
      fallbackReviewCopy[locale].explanation(item.translation),
    usageTip:
      teaching?.usageTip ?? fallbackReviewCopy[locale].usageTip(sourceText),
    answer: teaching?.answer ?? {
      mode: "text",
      acceptedAnswers: item.translation ? [item.translation] : [],
      expectedAnswer: item.translation ?? fallbackReviewCopy[locale].noAnswer,
    },
    ratingIntervalsMinutes: Object.fromEntries(
      reviewRatings.map((rating) => [
        rating,
        scheduleReview(
          {
            intervalMinutes: item.intervalMinutes ?? 0,
            easeFactor: item.easeFactor ?? 2.5,
            repetitions: item.repetitions,
            lapses: item.lapses ?? 0,
          },
          rating,
        ).intervalMinutes,
      ]),
    ) as Record<ReviewRating, number>,
    dueAt: item.dueAt.toISOString(),
    repetitions: item.repetitions,
  };
};

const fallbackReviewCopy: Record<
  InterfaceLocale,
  {
    explanation: (translation: string | null) => string;
    usageTip: (sourceText: string) => string;
    noAnswer: string;
  }
> = {
  pl: {
    explanation: (translation) =>
      translation
        ? `Poprawna odpowiedź: ${translation}`
        : "Przypomnij sobie znaczenie tego słowa lub zdania.",
    usageTip: (sourceText) =>
      `Zwróć uwagę, jak odpowiedź pasuje do kontekstu zadania: „${sourceText}”`,
    noAnswer: "Brak zapisanej odpowiedzi",
  },
  en: {
    explanation: (translation) =>
      translation
        ? `Correct answer: ${translation}`
        : "Recall the meaning of this word or sentence.",
    usageTip: (sourceText) =>
      `Notice how the answer fits the task context: “${sourceText}”`,
    noAnswer: "No saved answer",
  },
  th: {
    explanation: (translation) =>
      translation
        ? `คำตอบที่ถูกต้อง: ${translation}`
        : "ลองนึกถึงความหมายของคำหรือประโยคนี้",
    usageTip: (sourceText) =>
      `สังเกตว่าคำตอบเข้ากับบริบทของโจทย์อย่างไร: “${sourceText}”`,
    noAnswer: "ไม่มีคำตอบที่บันทึกไว้",
  },
};

/**
 * Shared per-request collaborators of the learning services: resolving the
 * caller's course participation and recording learning events.
 */
@Injectable()
export class LearningContext {
  constructor(
    private readonly prisma: PrismaService,
    readonly logger: AppLogger,
  ) {}

  userCourse(userId: string, language: CourseLanguage) {
    return requireUserCourse(this.prisma, userId, language);
  }

  async event(
    userId: string,
    userCourseId: string | null,
    courseId: string | null,
    name: string,
    properties: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.learningEvent.create({
      data: {
        userId,
        ...(userCourseId ? { userCourseId } : {}),
        ...(courseId ? { courseId } : {}),
        name,
        properties: properties as never,
      },
    });
    this.logger.log({ event: name, userId }, "Learning");
  }
}
