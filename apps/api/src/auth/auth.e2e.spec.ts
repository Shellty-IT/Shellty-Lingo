import type { Server } from "node:http";
import { randomUUID } from "node:crypto";

import { type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type {
  AccountExportResponse,
  SessionResponse,
} from "@shellty/api-contracts";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppModule } from "../app.module";
import { API_ENVIRONMENT } from "../core/app-logger";
import { PrismaService } from "../core/prisma.service";
import { AccountPrivacyService } from "./account-privacy.service";

const databaseDescribe =
  process.env.RUN_DATABASE_E2E === "true" ? describe : describe.skip;

databaseDescribe("authentication database flow", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `e2e-${randomUUID()}@example.test`;
  const password = "E2e-password-that-is-long-enough";

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix("v1");
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { email } });
    await app?.close();
  });

  it("registers, configures a course and detects refresh-token reuse", async () => {
    const registration = await request(app.getHttpServer() as Server)
      .post("/v1/auth/register")
      .send({ email, password, displayName: "E2E Learner" })
      .expect(201);
    const first = registration.body as unknown as SessionResponse;

    const onboarding = await request(app.getHttpServer() as Server)
      .post("/v1/auth/onboarding")
      .set("authorization", `Bearer ${first.accessToken}`)
      .send({
        locale: "pl",
        language: "en",
        goal: "work",
        dailyMinutes: 15,
        timezone: "Europe/Warsaw",
      })
      .expect(201);
    const onboardingBody = onboarding.body as unknown as {
      profile?: {
        activeCourseLanguage?: unknown;
        onboardingCompleted?: unknown;
      };
    };
    expect(onboardingBody.profile).toMatchObject({
      activeCourseLanguage: "en",
      onboardingCompleted: true,
    });

    const refresh = await request(app.getHttpServer() as Server)
      .post("/v1/auth/refresh")
      .send({ refreshToken: first.refreshToken })
      .expect(201);
    const rotated = refresh.body as unknown as SessionResponse;
    expect(rotated.refreshToken).not.toBe(first.refreshToken);

    const reuse = await request(app.getHttpServer() as Server)
      .post("/v1/auth/refresh")
      .send({ refreshToken: first.refreshToken })
      .expect(401);
    const reuseBody = reuse.body as unknown as {
      error?: { code?: unknown; correlationId?: unknown };
    };
    expect(reuseBody.error?.code).toBe("SESSION_REVOKED");
    expect(typeof reuseBody.error?.correlationId).toBe("string");

    await request(app.getHttpServer() as Server)
      .post("/v1/auth/refresh")
      .send({ refreshToken: rotated.refreshToken })
      .expect(401);
  });

  it("exports only the caller's data and permanently removes only due accounts", async () => {
    const database = new URL(
      app.get<{ DATABASE_URL: string }>(API_ENVIRONMENT).DATABASE_URL,
    );
    expect(["localhost", "127.0.0.1"]).toContain(database.hostname);
    expect(["/shellty_lingo_ci", "/shellty_stage1_test"]).toContain(
      database.pathname,
    );
    const server = request(app.getHttpServer() as Server);
    const register = async () => {
      const response = await server
        .post("/v1/auth/register")
        .send({ email: `privacy-${randomUUID()}@example.test`, password })
        .expect(201);
      return response.body as SessionResponse;
    };
    const account = await register();
    const other = await register();
    const userId = account.user.id;
    const authorization = `Bearer ${account.accessToken}`;
    try {
      const existingExport = await prisma.dataExportRequest.create({
        data: { userId },
      });
      const course = await prisma.userCourse.create({
        data: { userId, language: "en", learningGoal: "work" },
      });
      await prisma.supportTicket.create({
        data: {
          userId,
          category: "account",
          subject: "Export fixture",
          message: "My support request",
        },
      });
      await prisma.pushDevice.create({
        data: { userId, token: "ExpoPushToken[private-export-test]" },
      });
      await server.post("/v1/auth/me/export").expect(401);
      const exported = await server
        .post("/v1/auth/me/export")
        .set("authorization", authorization)
        .send({ userId: other.user.id })
        .expect("cache-control", "no-store")
        .expect(201);
      const body = exported.body as AccountExportResponse;
      expect(body).toMatchObject({
        id: existingExport.id,
        status: "completed",
        data: {
          account: {
            email: account.user.email,
            courses: [{ id: course.id }],
            supportTickets: [{ subject: "Export fixture" }],
          },
        },
      });
      expect(exported.text).not.toContain(other.user.email);
      for (const secret of [
        "passwordHash",
        "tokenHash",
        "private-export-test",
        "ipHash",
      ]) {
        expect(exported.text).not.toContain(secret);
      }

      const remove = () =>
        server
          .delete("/v1/auth/me")
          .set("authorization", authorization)
          .expect(200);
      const [first, retry] = await Promise.all([remove(), remove()]);
      const scheduled = first.body as { id: string; scheduledFor: string };
      expect(retry.body).toEqual(scheduled);
      expect(
        await prisma.accountDeletionRequest.count({ where: { userId } }),
      ).toBe(1);
      await server
        .get("/v1/operations/privacy")
        .set("authorization", authorization)
        .expect(200)
        .expect((res) => {
          expect(
            (res.body as { deletionScheduledFor: string }).deletionScheduledFor,
          ).toBe(scheduled.scheduledFor);
        });

      const worker = app.get(AccountPrivacyService);
      const due = new Date(scheduled.scheduledFor);
      await prisma.accountDeletionRequest.create({
        data: {
          userId: other.user.id,
          scheduledFor: new Date(due.getTime() + 60_000),
        },
      });
      expect(await worker.deleteDueAccounts(new Date(due.getTime() - 1))).toBe(
        0,
      );
      const processed = await Promise.all([
        worker.deleteDueAccounts(due),
        worker.deleteDueAccounts(due),
      ]);
      expect(processed.sort()).toEqual([0, 1]);
      expect(
        await prisma.user.findUnique({ where: { id: userId } }),
      ).toBeNull();
      expect(await prisma.userCourse.count({ where: { userId } })).toBe(0);
      expect(await prisma.supportTicket.count({ where: { userId } })).toBe(0);
      expect(await prisma.dataExportRequest.count({ where: { userId } })).toBe(
        0,
      );
      expect(await prisma.auditLog.count({ where: { userId } })).toBe(0);
      expect(
        await prisma.pushDevice.findUnique({ where: { userId } }),
      ).toBeNull();
      await server
        .get("/v1/auth/me")
        .set("authorization", authorization)
        .expect(401);
      await server
        .post("/v1/auth/refresh")
        .send({ refreshToken: account.refreshToken })
        .expect(401);
      await server
        .get("/v1/auth/me")
        .set("authorization", `Bearer ${other.accessToken}`)
        .expect(200);
    } finally {
      await prisma.user.deleteMany({
        where: { id: { in: [userId, other.user.id] } },
      });
    }
  });
});
