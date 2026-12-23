import {
  Injectable,
  UnauthorizedException,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { AppLogger } from "../core/app-logger";
import { PrismaService } from "../core/prisma.service";
import type { Prisma } from "../generated/prisma/client";

@Injectable()
export class AccountPrivacyService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      if (this.running) return;
      this.running = true;
      void this.deleteDueAccounts()
        .then((deleted) => {
          if (deleted) this.logger.log({ event: "accounts_deleted", deleted });
        })
        .catch(() =>
          this.logger.error({ event: "account_deletion_job_failed" }),
        )
        .finally(() => (this.running = false));
    }, 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async export(userId: string) {
    return this.prisma.$transaction(async (transaction) => {
      await this.lockAccount(transaction, userId);
      const account = await transaction.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          emailVerifiedAt: true,
          role: true,
          createdAt: true,
          updatedAt: true,
          profile: true,
          courses: {
            include: {
              learningSessions: {
                include: {
                  attempts: { include: { correction: true } },
                  tutorHints: true,
                  placementAnswers: true,
                },
              },
              lessonProgress: true,
              reviewItems: { include: { attempts: true } },
              dailyActivities: true,
              rewards: true,
              achievements: true,
              conversations: { include: { messages: true } },
            },
          },
          learningEvents: true,
          conversationReports: true,
          consents: true,
          notificationPreferences: true,
          notificationDeliveries: {
            omit: { pushToken: true, providerTicket: true },
          },
          subscriptions: { omit: { originalTransactionId: true } },
          entitlements: true,
          supportTickets: true,
          deletions: true,
          auditLogs: { select: { event: true, createdAt: true } },
        },
      });
      const pending = await transaction.dataExportRequest.findFirst({
        where: { userId, status: { in: ["pending", "processing"] } },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      const request = pending
        ? await transaction.dataExportRequest.update({
            where: { id: pending.id },
            data: { status: "completed" },
            select: { id: true },
          })
        : await transaction.dataExportRequest.create({
            data: { userId, status: "completed" },
            select: { id: true },
          });
      await transaction.auditLog.create({
        data: { userId, event: "data_export_generated" },
      });
      return {
        id: request.id,
        status: "completed" as const,
        data: { version: 1, exportedAt: new Date().toISOString(), account },
      };
    });
  }

  async scheduleDeletion(userId: string) {
    return this.prisma.$transaction(async (transaction) => {
      await this.lockAccount(transaction, userId);
      const pending = await transaction.accountDeletionRequest.findFirst({
        where: { userId, status: { in: ["pending", "processing"] } },
        orderBy: { scheduledFor: "asc" },
      });
      if (pending)
        return {
          id: pending.id,
          scheduledFor: pending.scheduledFor.toISOString(),
        };

      const scheduledFor = new Date(Date.now() + 14 * 86_400_000);
      const { id } = await transaction.accountDeletionRequest.create({
        data: { userId, scheduledFor },
      });
      await transaction.auditLog.create({
        data: { userId, event: "account_deletion_requested" },
      });
      return { id, scheduledFor: scheduledFor.toISOString() };
    });
  }

  async deleteDueAccounts(now = new Date()): Promise<number> {
    return this.prisma.$transaction(async (transaction) => {
      const accounts = await transaction.$queryRaw<{ id: string }[]>`
        SELECT u.id FROM users u
        WHERE EXISTS (
          SELECT 1 FROM account_deletion_requests r
          WHERE r.user_id = u.id AND r.scheduled_for <= ${now}
            AND r.status IN ('pending', 'processing')
        )
        ORDER BY u.id
        LIMIT 25
        FOR UPDATE OF u SKIP LOCKED
      `;
      if (!accounts.length) return 0;
      const ids = accounts.map(({ id }) => id);
      await transaction.auditLog.deleteMany({ where: { userId: { in: ids } } });
      return (await transaction.user.deleteMany({ where: { id: { in: ids } } }))
        .count;
    });
  }

  private async lockAccount(
    transaction: Prisma.TransactionClient,
    userId: string,
  ) {
    const rows = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE
    `;
    if (!rows.length) throw new UnauthorizedException();
  }
}
