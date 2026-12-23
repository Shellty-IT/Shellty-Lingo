import { BadRequestException, Injectable } from "@nestjs/common";
import { findNextCourseLesson } from "@shellty/api-contracts";
import type {
  InterfaceLocale,
  ProgressDashboardResponse,
  ThaiPathResponse,
  TodayPlanResponse,
} from "@shellty/api-contracts";

import { CourseStructureCache } from "../core/course-structure-cache";
import { PrismaService } from "../core/prisma.service";
import { parseLanguage, parseLocale } from "../core/request-input";
import { requireUserCourse } from "../core/user-course";
import { ReleaseService } from "../release/release.service";
import {
  buildTodayPlan,
  calculateCalendarStreak,
  localDateKey,
  localDayBounds,
  localDayRange,
  weekStartKey,
} from "./growth-engine";
import { consolidatedPhraseFilter } from "./motivation";

const progressCopy = {
  pl: {
    explanation:
      "Skuteczność to udział poprawnych prób. Seria obejmuje kolejne dni z aktywnością i może kończyć się wczoraj.",
    englishErrors: "Szyk zdania",
    thaiErrors: "Tony i partykuły",
    firstLesson: "Pierwsza lekcja",
    fiveDays: "Pięć aktywnych dni",
    twentyPhrases: "20 utrwalonych zwrotów",
    firstConversation: "Pierwsza rozmowa",
    badgeConditions: [
      "Ukończ lekcję",
      "Ucz się przez pięć aktywnych dni",
      "Utrwal 20 zwrotów w co najmniej dwóch powtórkach",
      "Ukończ rozmowę",
    ],
  },
  en: {
    explanation:
      "Accuracy is the share of correct attempts. A streak covers consecutive active days and may end yesterday.",
    englishErrors: "Word order",
    thaiErrors: "Tones and particles",
    firstLesson: "First lesson",
    fiveDays: "Five active days",
    twentyPhrases: "20 phrases retained",
    firstConversation: "First conversation",
    badgeConditions: [
      "Finish a lesson",
      "Study on five active days",
      "Retain 20 phrases through at least two reviews each",
      "Finish a conversation",
    ],
  },
  th: {
    explanation:
      "ความแม่นยำคือสัดส่วนคำตอบที่ถูกต้อง ส่วนสถิติต่อเนื่องนับวันที่เรียนติดกันและอาจสิ้นสุดเมื่อวาน",
    englishErrors: "ลำดับคำ",
    thaiErrors: "เสียงวรรณยุกต์และคำลงท้าย",
    firstLesson: "บทเรียนแรก",
    fiveDays: "เรียนครบ 5 วัน",
    twentyPhrases: "จำได้ 20 วลี",
    firstConversation: "บทสนทนาแรก",
    badgeConditions: [
      "เรียนจบบทเรียน",
      "เรียนให้ครบห้าวัน",
      "ทบทวน 20 วลีอย่างน้อยวลีละสองครั้ง",
      "จบบทสนทนา",
    ],
  },
} as const;

const thaiPathDisclaimer: Record<InterfaceLocale, string> = {
  pl: "Ćwiczenia pomagają rozpoznawać tony, ale aplikacja nie ocenia automatycznie wymowy.",
  en: "These exercises help you recognize tones, but the app does not assess pronunciation automatically.",
  th: "แบบฝึกหัดช่วยฝึกการแยกเสียงวรรณยุกต์ แต่แอปยังไม่ประเมินการออกเสียงโดยอัตโนมัติ",
};

const completedActivityNames = [
  "lesson_completed",
  "review_completed",
  "conversation_completed",
  "listening_completed",
] as const;

const eventMinutes = (event: { name: string; properties: unknown }): number => {
  const properties = event.properties as { minutes?: unknown };
  if (typeof properties.minutes === "number")
    return Math.max(0, properties.minutes);
  if (event.name === "lesson_completed") return 5;
  if (event.name === "conversation_completed") return 5;
  return 2;
};

@Injectable()
export class GrowthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly release: ReleaseService,
    private readonly courseStructure: CourseStructureCache,
  ) {}

  async today(
    userId: string,
    languageValue?: string,
    localeValue = "en",
  ): Promise<TodayPlanResponse> {
    const language = parseLanguage(languageValue);
    const locale = parseLocale(localeValue);
    const userCourse = await requireUserCourse(this.prisma, userId, language);
    const now = new Date();
    const today = localDayBounds(now, userCourse.timezone);
    const [
      dueReviews,
      courses,
      thaiUnits,
      conversationAvailable,
      progress,
      todayEvents,
      daily,
    ] = await Promise.all([
      this.prisma.reviewItem.count({
        where: {
          userCourseId: userCourse.id,
          level: userCourse.currentLevel,
          dueAt: { lte: now },
        },
      }),
      this.courseStructure.get(language, userCourse.currentLevel),
      language === "th"
        ? this.prisma.thaiScriptUnit.count({
            where: { published: true, expertReviewed: true },
          })
        : Promise.resolve(0),
      this.release.isAvailable(userId, "ai_conversations"),
      this.prisma.lessonProgress.findMany({
        where: { userCourseId: userCourse.id },
        select: { lessonId: true, status: true, completedAt: true },
      }),
      this.prisma.learningEvent.findMany({
        where: {
          userCourseId: userCourse.id,
          name: {
            in: [
              "lesson_completed",
              "review_completed",
              "conversation_completed",
            ],
          },
          createdAt: { gte: today.start, lt: today.end },
        },
        select: { name: true, properties: true },
      }),
      this.prisma.dailyActivity.findUnique({
        where: {
          userCourseId_localDate: {
            userCourseId: userCourse.id,
            localDate: localDateKey(now, userCourse.timezone),
          },
        },
      }),
    ]);
    const statuses = new Map(
      progress.map((item) => [
        item.lessonId,
        item.completedAt ? "completed" : item.status,
      ]),
    );
    const next = findNextCourseLesson(
      courses,
      (lesson) => statuses.get(lesson.id) ?? "not_started",
    );
    const translatedTitle = next
      ? await this.prisma.translation.findUnique({
          where: {
            entityType_entityId_locale_field: {
              entityType: "lesson_revision",
              entityId: next.lesson.publishedRevisionId,
              locale,
              field: "title",
            },
          },
        })
      : null;
    const completedMinutes = todayEvents.reduce(
      (sum, event) => sum + eventMinutes(event),
      0,
    );
    const plan = buildTodayPlan({
      language,
      locale,
      dailyMinutes: userCourse.dailyMinutes,
      dueReviews,
      nextLesson: next
        ? {
            slug: next.lesson.slug,
            target: next.target,
            title:
              translatedTitle?.verifiedAt && translatedTitle.value
                ? translatedTitle.value
                : next.lesson.title,
            minutes: next.lesson.estimatedMinutes,
          }
        : undefined,
      thaiUnitsRemaining: thaiUnits,
      conversationRecommended: conversationAvailable,
      completedItems: todayEvents.length,
      completedMinutes,
    });
    const dailyTasks: NonNullable<TodayPlanResponse["dailyTasks"]> = [];
    const planned = new Set(plan.items.map(({ kind }) => kind));
    if (daily?.lessonCount || (next && planned.has("lesson")))
      dailyTasks.push({
        kind: "lesson",
        completed: Boolean(daily?.lessonCount),
      });
    if (daily?.reviewCompletedAt || planned.has("review"))
      dailyTasks.push({
        kind: "review",
        completed: Boolean(daily?.reviewCompletedAt),
      });
    if (daily?.conversationCount || planned.has("conversation"))
      dailyTasks.push({
        kind: "conversation",
        completed: Boolean(daily?.conversationCount),
      });
    return { ...plan, dailyTasks };
  }

  async thaiPath(
    userId: string,
    localeValue = "en",
  ): Promise<ThaiPathResponse> {
    const locale = parseLocale(localeValue);
    const course = await requireUserCourse(this.prisma, userId, "th");
    const units = await this.prisma.thaiScriptUnit.findMany({
      where: { published: true, expertReviewed: true },
      orderBy: { position: "asc" },
    });
    const translations = await this.prisma.translation.findMany({
      where: {
        entityType: "thai_script_unit",
        entityId: { in: units.map((unit) => unit.id) },
        locale,
        field: { in: ["name", "meaning", "exampleTranslation"] },
        verifiedAt: { not: null },
      },
      select: { entityId: true, field: true, value: true },
    });
    const localized = new Map(
      translations.map((translation) => [
        `${translation.entityId}:${translation.field}`,
        translation.value,
      ]),
    );
    return {
      transliterationVisible: course.thaiTransliterationEnabled,
      transliterationFadePercent: course.thaiTransliterationEnabled ? 100 : 0,
      disclaimer: thaiPathDisclaimer[locale],
      units: units.map((unit) => ({
        id: unit.id,
        kind: unit.kind,
        glyph: unit.glyph,
        name: localized.get(`${unit.id}:name`) ?? unit.name,
        transliteration: unit.transliteration,
        meaning: localized.get(`${unit.id}:meaning`) ?? unit.meaning,
        toneClass: unit.toneClass as "low" | "mid" | "high" | undefined,
        tone: unit.tone as
          | "mid"
          | "low"
          | "falling"
          | "high"
          | "rising"
          | undefined,
        audioUrl: unit.audioUrl ?? undefined,
        example: {
          ...(unit.example as ThaiPathResponse["units"][number]["example"]),
          translation:
            localized.get(`${unit.id}:exampleTranslation`) ??
            (unit.example as ThaiPathResponse["units"][number]["example"])
              .translation,
        },
      })),
    };
  }

  async setTransliteration(userId: string, enabled: boolean) {
    const course = await requireUserCourse(this.prisma, userId, "th");
    await this.prisma.userCourse.update({
      where: { id: course.id },
      data: { thaiTransliterationEnabled: enabled },
    });
    return { enabled };
  }

  async progress(
    userId: string,
    languageValue?: string,
    localeValue = "en",
  ): Promise<ProgressDashboardResponse> {
    const language = parseLanguage(languageValue);
    const locale = parseLocale(localeValue);
    const copy = progressCopy[locale];
    const course = await requireUserCourse(this.prisma, userId, language);
    const now = new Date();
    const week = localDayRange(now, course.timezone, 7);
    const today = localDateKey(now, course.timezone);
    const monday = weekStartKey(today);
    const [progress, attempts, words, events, activityDays, xp, grants] =
      await Promise.all([
        this.prisma.lessonProgress.findMany({
          where: { userCourseId: course.id },
        }),
        this.prisma.exerciseAttempt.findMany({
          where: { session: { userCourseId: course.id } },
          select: { correct: true },
        }),
        this.prisma.reviewItem.count({
          where: consolidatedPhraseFilter(course.id),
        }),
        this.prisma.learningEvent.findMany({
          where: {
            userCourseId: course.id,
            name: { in: [...completedActivityNames] },
            createdAt: { gte: week.start, lt: week.end },
          },
          select: { createdAt: true, properties: true, name: true },
        }),
        this.prisma.dailyActivity.findMany({
          where: {
            userCourseId: course.id,
            qualifiedAt: { not: null },
            localDate: { lte: today },
          },
          select: { localDate: true },
        }),
        this.prisma.rewardLedger.aggregate({
          where: { userCourseId: course.id },
          _sum: { xp: true },
        }),
        this.prisma.achievementGrant.findMany({
          where: { userCourseId: course.id },
        }),
      ]);
    const lastSevenDays = week.keys.map((key) => {
      const minutes = events
        .filter(
          (event) => localDateKey(event.createdAt, course.timezone) === key,
        )
        .reduce((sum, event) => sum + eventMinutes(event), 0);
      return { date: key, minutes };
    });
    const minutes = lastSevenDays.reduce((sum, day) => sum + day.minutes, 0);
    const completed = progress.filter(
      (item) => item.status === "completed" || item.completedAt,
    ).length;
    const correct = attempts.filter((attempt) => attempt.correct).length;
    const earned = new Map(
      grants.map((grant) => [grant.badge, grant.earnedAt]),
    );
    const badges = [
      { id: "first-lesson", title: copy.firstLesson },
      { id: "five-days", title: copy.fiveDays },
      { id: "twenty-phrases", title: copy.twentyPhrases },
      { id: "first-conversation", title: copy.firstConversation },
    ].map((badge, index) => ({
      ...badge,
      condition: copy.badgeConditions[index],
      earned: earned.has(badge.id),
      earnedAt: earned.get(badge.id)?.toISOString(),
    }));
    return {
      language,
      level: course.currentLevel,
      explanation: copy.explanation,
      motivation: {
        xp: xp._sum.xp ?? 0,
        weeklyGoalDays: course.weeklyGoalDays,
        weeklyActiveDays: activityDays.filter(
          ({ localDate }) => localDate >= monday,
        ).length,
      },
      metrics: {
        minutes,
        lessonsCompleted: completed,
        wordsLearned: words,
        accuracyPercent: attempts.length
          ? Math.round((correct / attempts.length) * 100)
          : 0,
        streakDays: calculateCalendarStreak(
          activityDays.map(({ localDate }) => localDate),
          today,
        ),
        weeklyGoalMinutes: course.dailyMinutes * 5,
        weeklyMinutes: minutes,
      },
      commonErrors: [
        {
          label: language === "th" ? copy.thaiErrors : copy.englishErrors,
          count: attempts.length - correct,
        },
      ],
      badges,
      lastSevenDays,
    };
  }

  async updateWeeklyGoal(
    userId: string,
    languageValue: unknown,
    days: unknown,
  ) {
    if (
      (languageValue !== "en" && languageValue !== "th") ||
      (days !== 3 && days !== 5 && days !== 7)
    )
      throw new BadRequestException(
        "Choose a course and a goal of 3, 5 or 7 days.",
      );
    const course = await requireUserCourse(this.prisma, userId, languageValue);
    await this.prisma.userCourse.update({
      where: { id: course.id },
      data: { weeklyGoalDays: days },
    });
    return { weeklyGoalDays: days };
  }
}
