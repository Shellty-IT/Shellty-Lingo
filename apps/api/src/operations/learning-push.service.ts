import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import {
  findNextCourseLesson,
  type InterfaceLocale,
} from "@shellty/api-contracts";
import type { ApiEnvironment } from "@shellty/config";
import { API_ENVIRONMENT, AppLogger } from "../core/app-logger";
import { CourseStructureCache } from "../core/course-structure-cache";
import { PrismaService } from "../core/prisma.service";
import { localDateKey } from "../growth/growth-engine";
import { lockActivityCourse } from "../growth/motivation";
import { isRecord } from "../core/type-guards";
import { shouldQueueNotification } from "./operations-engine";

const reminderCopy = {
  pl: {
    lesson: "Czeka następna lekcja. Otwórz plan na dziś.",
    reviews: (count: number) =>
      `Powtórki do zrobienia: ${count}. Zacznij od krótkiej sesji.`,
  },
  en: {
    lesson: "Your next lesson is ready. Open today's plan.",
    reviews: (count: number) =>
      `${count} reviews are due. Start with a short session.`,
  },
  th: {
    lesson: "บทเรียนถัดไปพร้อมแล้ว เปิดแผนการเรียนวันนี้",
    reviews: (count: number) =>
      `มี ${count} รายการให้ทบทวน เริ่มฝึกสั้น ๆ ได้เลย`,
  },
};

@Injectable()
export class LearningPushService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly courses: CourseStructureCache,
    private readonly logger: AppLogger,
    @Inject(API_ENVIRONMENT) private readonly environment: ApiEnvironment,
  ) {}

  onModuleInit() {
    if (this.environment.LEARNING_PUSH_ENABLED !== "true") return;
    this.timer = setInterval(() => {
      void this.tick().catch(() => {
        this.logger.error({ event: "learning_push_job_failed" }, "Operations");
      });
    }, 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      await this.deliverDue(now);
      await this.checkReceipts(now);
    } finally {
      this.running = false;
    }
  }

  private async deliverDue(now: Date) {
    const preferences = await this.prisma.notificationPreference.findMany({
      where: {
        kind: "learning_reminder",
        enabled: true,
        user: { pushDevice: { isNot: null } },
      },
      include: { user: { select: { profile: true, pushDevice: true } } },
    });

    for (const preference of preferences) {
      const schedule = shouldQueueNotification(now, preference);
      const language = preference.user.profile?.activeCourseLanguage;
      const token = preference.user.pushDevice?.token;
      if (!schedule.queue || !token || (language !== "en" && language !== "th"))
        continue;
      const userId = preference.userId;
      const course = await this.prisma.userCourse.findUnique({
        where: { userId_language: { userId, language } },
      });
      if (!course) continue;
      const idempotencyKey = `${userId}:learning_reminder:${schedule.localDate}`;
      const catalog = await this.courses.get(language, course.currentLevel);
      const claimed = await this.prisma.$transaction(async (transaction) => {
        const locked = await lockActivityCourse(transaction, course.id);
        if (locked.currentLevel !== course.currentLevel) return;
        const today = localDateKey(now, locked.timezone);
        const [activity, current, device, profile] = await Promise.all([
          transaction.dailyActivity.findUnique({
            where: {
              userCourseId_localDate: {
                userCourseId: course.id,
                localDate: today,
              },
            },
          }),
          transaction.notificationPreference.findUnique({
            where: { id: preference.id },
          }),
          transaction.pushDevice.findUnique({ where: { userId } }),
          transaction.userProfile.findUnique({ where: { userId } }),
        ]);
        if (
          activity?.qualifiedAt ||
          !current ||
          !shouldQueueNotification(now, current).queue ||
          current.timezone !== preference.timezone ||
          device?.token !== token ||
          profile?.activeCourseLanguage !== language
        )
          return;

        const due = await transaction.reviewItem.count({
          where: {
            userCourseId: course.id,
            level: course.currentLevel,
            dueAt: { lte: now },
          },
        });
        if (!due) {
          const progress = await transaction.lessonProgress.findMany({
            where: {
              userCourseId: course.id,
              OR: [{ status: "completed" }, { completedAt: { not: null } }],
            },
            select: { lessonId: true },
          });
          const completed = new Set(progress.map((item) => item.lessonId));
          if (
            !findNextCourseLesson(catalog, (lesson) =>
              completed.has(lesson.id) ? "completed" : "not_started",
            )
          )
            return;
        }

        await transaction.notificationDelivery.createMany({
          data: {
            userId,
            preferenceId: preference.id,
            idempotencyKey,
            scheduledAt: now,
          },
          skipDuplicates: true,
        });
        const delivery = await transaction.notificationDelivery.updateMany({
          where: { idempotencyKey, status: "queued" },
          data: { status: "sending", scheduledAt: now, pushToken: token },
        });
        return delivery.count
          ? { due, locale: profile.interfaceLocale }
          : undefined;
      });
      if (!claimed) continue;

      const copy =
        reminderCopy[claimed.locale as InterfaceLocale] ?? reminderCopy.en;
      try {
        const response = await this.expo("send", {
          to: token,
          title: "Shellty Lingo",
          body: claimed.due ? copy.reviews(claimed.due) : copy.lesson,
          channelId: "learning",
          ttl: 900,
          data: {
            kind: "learning_reminder",
            userId,
            language,
            action: claimed.due ? "reviews" : "today",
          },
        });
        const ticket =
          isRecord(response) && isRecord(response.data)
            ? response.data
            : undefined;
        if (ticket?.status === "ok" && typeof ticket.id === "string") {
          await this.prisma.notificationDelivery.update({
            where: { idempotencyKey },
            data: { status: "sent", sentAt: now, providerTicket: ticket.id },
          });
        } else {
          await this.fail(
            idempotencyKey,
            userId,
            token,
            this.errorCode(ticket),
          );
        }
      } catch {
        await this.fail(idempotencyKey, userId, token, "ExpoRequestFailed");
      }
    }
  }

  private async checkReceipts(now: Date) {
    const cutoff = new Date(now.getTime() - 15 * 60_000);
    const expired = new Date(now.getTime() - 24 * 60 * 60_000);
    await this.prisma.notificationDelivery.updateMany({
      where: { status: "sending", scheduledAt: { lt: cutoff } },
      data: {
        status: "failed",
        failureCode: "InterruptedSend",
        pushToken: null,
      },
    });
    await this.prisma.notificationDelivery.updateMany({
      where: { providerTicket: { not: null }, sentAt: { lte: expired } },
      data: {
        status: "failed",
        failureCode: "MissingReceipt",
        providerTicket: null,
        pushToken: null,
      },
    });
    const pending = await this.prisma.notificationDelivery.findMany({
      where: { providerTicket: { not: null }, sentAt: { lte: cutoff } },
      orderBy: { sentAt: "asc" },
      take: 100,
    });
    if (!pending.length) return;
    const response = await this.expo("getReceipts", {
      ids: pending.map((item) => item.providerTicket),
    });
    if (!isRecord(response) || !isRecord(response.data)) return;
    for (const item of pending) {
      const receipt = response.data[item.providerTicket!];
      if (!isRecord(receipt)) continue;
      if (receipt.status === "ok") {
        await this.prisma.notificationDelivery.update({
          where: { id: item.id },
          data: { providerTicket: null, pushToken: null },
        });
      } else if (receipt.status === "error") {
        await this.fail(
          item.idempotencyKey,
          item.userId,
          item.pushToken,
          this.errorCode(receipt),
        );
      }
    }
  }

  private async fail(
    idempotencyKey: string,
    userId: string,
    token: string | null,
    code: string,
  ) {
    await this.prisma.$transaction([
      this.prisma.notificationDelivery.update({
        where: { idempotencyKey },
        data: {
          status: "failed",
          failureCode: code,
          providerTicket: null,
          pushToken: null,
        },
      }),
      ...(token && code === "DeviceNotRegistered"
        ? [this.prisma.pushDevice.deleteMany({ where: { userId, token } })]
        : []),
    ]);
  }

  private errorCode(ticket: Record<string, unknown> | undefined) {
    const code = ticket?.details;
    return isRecord(code) &&
      typeof code.error === "string" &&
      /^[a-zA-Z]{1,50}$/.test(code.error)
      ? code.error
      : "ExpoPushRejected";
  }

  private async expo(
    path: "send" | "getReceipts",
    data: unknown,
  ): Promise<unknown> {
    const secret = this.environment.EXPO_PUSH_ACCESS_TOKEN;
    const response = await fetch(`https://exp.host/--/api/v2/push/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok)
      throw new Error(`Expo push request failed with HTTP ${response.status}.`);
    return response.json();
  }
}
