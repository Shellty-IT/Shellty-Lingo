import { BadRequestException, Injectable } from "@nestjs/common";
import type {
  NotificationKind,
  NotificationPreferenceContract,
  PrivacySettingsResponse,
} from "@shellty/api-contracts";
import { AppLogger } from "../core/app-logger";
import {
  isValidTime,
  isValidTimezone,
  isQuietTime,
  shouldQueueNotification,
} from "./operations-engine";
import { PrismaService } from "../core/prisma.service";

const kinds: NotificationKind[] = [
  "learning_reminder",
  "review_due",
  "product_updates",
];
const policyVersion = "2026-07-15";
const validPushToken = (value: unknown): value is string =>
  typeof value === "string" &&
  /^(?:Exponent|Expo)PushToken\[[a-zA-Z0-9_-]{10,120}\]$/.test(value);

@Injectable()
export class OperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: AppLogger,
  ) {}

  async privacySettings(userId: string): Promise<PrivacySettingsResponse> {
    const [preferences, learningReminderAvailable, deletion] =
      await Promise.all([
        this.ensurePreferences(userId),
        this.hasLearningActivity(userId),
        this.prisma.accountDeletionRequest.findFirst({
          where: { userId, status: { in: ["pending", "processing"] } },
          orderBy: { scheduledFor: "asc" },
          select: { scheduledFor: true },
        }),
      ]);
    return {
      policyVersion,
      termsVersion: policyVersion,
      conversationRetentionDays: 30,
      diagnosticLogRetentionDays: 30,
      exportLinkRetentionHours: 24,
      preferences: preferences.map((item) => this.contract(item)),
      learningReminderAvailable,
      deletionScheduledFor: deletion?.scheduledFor.toISOString(),
    };
  }

  async updatePreference(
    userId: string,
    input: {
      kind?: string;
      enabled?: boolean;
      localTime?: string;
      timezone?: string;
      quietHoursStart?: string;
      quietHoursEnd?: string;
      weekdays?: number[];
      pushToken?: string;
    },
  ): Promise<NotificationPreferenceContract> {
    if (!kinds.includes(input.kind as NotificationKind))
      throw new BadRequestException({
        code: "UNKNOWN_NOTIFICATION_TYPE",
        message: "Unknown notification type.",
      });
    const timezone = input.timezone ?? "UTC";
    const localTime = input.localTime ?? "19:00";
    const quietHoursStart = input.quietHoursStart ?? "22:00";
    const quietHoursEnd = input.quietHoursEnd ?? "07:00";
    if (
      !isValidTimezone(timezone) ||
      ![localTime, quietHoursStart, quietHoursEnd].every(isValidTime)
    )
      throw new BadRequestException({
        code: "INVALID_REMINDER_SCHEDULE",
        message: "Invalid timezone or local time.",
      });
    const kind = input.kind as NotificationKind;
    const enabled = input.enabled === true;
    if (
      kind === "learning_reminder" &&
      enabled &&
      isQuietTime(localTime, quietHoursStart, quietHoursEnd)
    )
      throw new BadRequestException({
        code: "REMINDER_IN_QUIET_HOURS",
        message: "Choose a reminder time outside quiet hours.",
      });
    if (
      input.weekdays !== undefined &&
      (!Array.isArray(input.weekdays) ||
        !input.weekdays.length ||
        input.weekdays.some(
          (day) => !Number.isInteger(day) || day < 1 || day > 7,
        ))
    )
      throw new BadRequestException("Choose at least one valid reminder day.");
    const weekdays =
      input.weekdays && [...new Set(input.weekdays)].sort((a, b) => a - b);
    const pushToken = input.pushToken;
    if (
      pushToken !== undefined &&
      (kind !== "learning_reminder" || !enabled || !validPushToken(pushToken))
    )
      throw new BadRequestException("Invalid learning reminder device.");

    if (
      kind === "learning_reminder" &&
      enabled &&
      !(await this.hasLearningActivity(userId))
    )
      throw new BadRequestException({
        code: "REMINDER_NEEDS_ACTIVITY",
        message: "Finish a learning activity before enabling reminders.",
      });

    const preference = await this.prisma.$transaction(async (transaction) => {
      const preference = await transaction.notificationPreference.upsert({
        where: { userId_kind: { userId, kind } },
        update: {
          enabled,
          localTime,
          timezone,
          quietHoursStart,
          quietHoursEnd,
          ...(weekdays ? { weekdays } : {}),
        },
        create: {
          userId,
          kind,
          enabled,
          localTime,
          timezone,
          quietHoursStart,
          quietHoursEnd,
          ...(weekdays ? { weekdays } : {}),
        },
      });
      if (pushToken) {
        await transaction.pushDevice.deleteMany({
          where: { token: pushToken, userId: { not: userId } },
        });
        await transaction.pushDevice.upsert({
          where: { userId },
          create: { userId, token: pushToken },
          update: { token: pushToken },
        });
      } else if (kind === "learning_reminder" && !enabled) {
        await transaction.pushDevice.deleteMany({ where: { userId } });
      }
      await transaction.consent.create({
        data: {
          userId,
          key: `notification:${kind}`,
          granted: enabled,
          version: policyVersion,
        },
      });
      await transaction.auditLog.create({
        data: {
          userId,
          event: enabled
            ? `notification_${kind}_enabled`
            : `notification_${kind}_disabled`,
        },
      });
      return preference;
    });
    return this.contract(preference);
  }

  private async hasLearningActivity(userId: string) {
    return Boolean(
      await this.prisma.dailyActivity.findFirst({
        where: { userCourse: { userId }, qualifiedAt: { not: null } },
        select: { localDate: true },
      }),
    );
  }

  async revokeDevice(userId: string, pushToken?: string) {
    if (!validPushToken(pushToken))
      throw new BadRequestException("Invalid device.");
    await this.prisma.pushDevice.deleteMany({
      where: { userId, token: pushToken },
    });
    return { revoked: true };
  }

  async support(
    userId: string,
    input: { category?: string; subject?: string; message?: string },
  ) {
    const category = input.category?.trim();
    const subject = input.subject?.trim();
    const message = input.message?.trim();
    if (!category || !subject || !message || message.length > 5000)
      throw new BadRequestException({
        code: "INVALID_SUPPORT_REQUEST",
        message: "Complete the support request.",
      });
    const ticket = await this.prisma.supportTicket.create({
      data: {
        userId,
        category: category.slice(0, 50),
        subject: subject.slice(0, 160),
        message,
      },
      select: { id: true, status: true, createdAt: true },
    });
    await this.prisma.auditLog.create({
      data: { userId, event: "support_ticket_created" },
    });
    return ticket;
  }

  async queueDueNotifications(now = new Date()): Promise<{ queued: number }> {
    const preferences = await this.prisma.notificationPreference.findMany({
      where: { enabled: true, kind: { not: "learning_reminder" } },
    });
    let queued = 0;
    for (const preference of preferences) {
      const decision = shouldQueueNotification(now, preference);
      if (!decision.queue) continue;
      const idempotencyKey = `${preference.userId}:${preference.kind}:${decision.localDate}`;
      const inserted = await this.prisma.notificationDelivery.createMany({
        data: {
          userId: preference.userId,
          preferenceId: preference.id,
          idempotencyKey,
          scheduledAt: now,
        },
        skipDuplicates: true,
      });
      queued += inserted.count;
    }
    this.logger.log({ event: "notifications_queued", queued }, "Operations");
    return { queued };
  }

  async runRetention(now = new Date()) {
    const before = (days: number) => new Date(now.getTime() - days * 86400000);
    const [conversations, logs, exports, deliveries] =
      await this.prisma.$transaction([
        this.prisma.aiConversation.deleteMany({
          where: { completedAt: { lt: before(30) } },
        }),
        this.prisma.auditLog.deleteMany({
          where: { createdAt: { lt: before(365) } },
        }),
        this.prisma.dataExportRequest.deleteMany({
          where: { status: "completed", createdAt: { lt: before(7) } },
        }),
        this.prisma.notificationDelivery.deleteMany({
          where: { createdAt: { lt: before(90) } },
        }),
      ]);
    const result = {
      conversations: conversations.count,
      auditLogs: logs.count,
      exports: exports.count,
      notificationDeliveries: deliveries.count,
    };
    this.logger.log({ event: "retention_completed", ...result }, "Operations");
    return result;
  }

  private async ensurePreferences(userId: string) {
    await this.prisma.$transaction(
      kinds.map((kind) =>
        this.prisma.notificationPreference.upsert({
          where: { userId_kind: { userId, kind } },
          update: {},
          create: { userId, kind },
        }),
      ),
    );
    return this.prisma.notificationPreference.findMany({
      where: { userId },
      orderBy: { kind: "asc" },
    });
  }

  private contract(preference: {
    kind: NotificationKind;
    enabled: boolean;
    localTime: string;
    timezone: string;
    weekdays: number[];
    quietHoursStart: string;
    quietHoursEnd: string;
  }): NotificationPreferenceContract {
    return {
      kind: preference.kind,
      enabled: preference.enabled,
      localTime: preference.localTime,
      timezone: preference.timezone,
      weekdays: preference.weekdays,
      quietHours: {
        start: preference.quietHoursStart,
        end: preference.quietHoursEnd,
      },
    };
  }
}
