import { createHash } from "node:crypto";

import { HttpException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import { estimatedConversationSpend } from "../ai/ai-cost";
import { ConversationService } from "./conversation.service";
import { GrowthService } from "./growth.service";

describe("daily AI budget accounting", () => {
  it("charges remote turns and speech but not deterministic fallback tokens", () => {
    const messages = [
      {
        role: "learner" as const,
        turnKey: "fallback-turn",
        inputTokens: 100,
        outputTokens: 0,
        speechCostUsd: 0,
        moderation: {},
      },
      {
        role: "assistant" as const,
        turnKey: "fallback-turn",
        inputTokens: 0,
        outputTokens: 100,
        speechCostUsd: 0,
        moderation: { servedBy: "deterministic-learning-fallback" },
      },
      {
        role: "learner" as const,
        turnKey: "remote-turn",
        inputTokens: 10,
        outputTokens: 0,
        speechCostUsd: 0.01,
        moderation: {},
      },
      {
        role: "assistant" as const,
        turnKey: "remote-turn",
        inputTokens: 0,
        outputTokens: 20,
        speechCostUsd: 0,
        moderation: { servedBy: "gemini" },
      },
    ];

    expect(estimatedConversationSpend(messages)).toBeCloseTo(0.01006);
  });
});

describe("GrowthService conversation idempotency", () => {
  it("rejects a lesson context that does not belong to the current completed course session", async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const create = vi.fn();
    const service = new ConversationService(
      {
        userCourse: {
          findUnique: vi
            .fn()
            .mockResolvedValue({ id: "own-en", currentLevel: "A1" }),
        },
        learningSession: { findFirst },
        aiConversation: { create },
      } as never,
      {} as never,
      { requireAvailable: vi.fn() } as never,
      {} as never,
      {} as never,
    );
    await expect(
      service.startConversation("user", {
        language: "en",
        scenarioId: "cafe",
        correctionMode: "important_only",
        idempotencyKey: "context-test",
        lessonSessionId: "11111111-1111-4111-8111-111111111111",
      }),
    ).rejects.toThrow("Completed lesson not found.");
    expect(findFirst.mock.calls[0]?.[0]).toMatchObject({
      where: {
        userCourseId: "own-en",
        kind: "lesson",
        status: "completed",
        lesson: { module: { course: { level: "A1" } } },
      },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("saves a selected conversation correction without resetting its review schedule", async () => {
    const insert = vi.fn();
    const service = new ConversationService(
      {
        aiConversation: {
          findFirst: vi.fn().mockResolvedValue({
            userCourseId: "own-en",
            level: "A1",
            scenarioId: "cafe",
            userCourse: { language: "en" },
            status: "completed",
            summary: {
              corrections: [
                {
                  original: "I wants tea",
                  corrected: "I want tea",
                  explanation: "Use want with I.",
                },
              ],
            },
          }),
        },
        reviewItem: {
          createMany: insert,
          findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "review-1" }),
        },
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await expect(
      service.saveConversationCorrection("user", "conversation-1", "0"),
    ).resolves.toEqual({ id: "review-1" });
    await service.saveConversationCorrection("user", "conversation-2", "0");
    expect(insert.mock.calls[0]?.[0]).toMatchObject({
      skipDuplicates: true,
      data: {
        userCourseId: "own-en",
        sourceKey: `conversation:A1:${createHash("sha256")
          .update(JSON.stringify(["i wants tea", "i want tea"]))
          .digest("hex")}`,
        sourceText: "I wants tea",
        translation: "I want tea",
      },
    });
    expect(insert.mock.calls[1]?.[0]).toEqual(insert.mock.calls[0]?.[0]);
    await expect(
      service.saveConversationCorrection("user", "conversation-1", "00"),
    ).rejects.toThrow();
    await expect(
      service.saveConversationCorrection("user", "conversation-1", "1"),
    ).rejects.toThrow();
  });

  it("recommends the exact unfinished lesson across tracks and preserves legacy completions", async () => {
    const get = vi.fn().mockResolvedValue([
      {
        slug: "en-basics",
        modules: [
          {
            slug: "first",
            lessons: [
              { id: "done", slug: "practice", title: "Completed practice" },
              { id: "pending", slug: "next", title: "New lesson" },
            ],
          },
        ],
      },
      {
        slug: "en-work",
        modules: [
          {
            slug: "meetings",
            lessons: [
              {
                id: "active",
                slug: "practice",
                title: "Meeting practice",
                publishedRevisionId: "active-revision",
                estimatedMinutes: 5,
              },
            ],
          },
        ],
      },
    ]);
    const findProgress = vi.fn().mockResolvedValue([
      { lessonId: "done", status: "in_progress", completedAt: new Date() },
      { lessonId: "active", status: "in_progress", completedAt: null },
    ]);
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-en",
          language: "en",
          currentLevel: "A1",
          dailyMinutes: 15,
          timezone: "UTC",
        }),
      },
      reviewItem: { count: vi.fn().mockResolvedValue(0) },
      lessonProgress: { findMany: findProgress },
      dailyActivity: { findUnique: vi.fn().mockResolvedValue(null) },
      learningEvent: { findMany: vi.fn().mockResolvedValue([]) },
      translation: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    const service = new GrowthService(
      prisma as never,
      { isAvailable: vi.fn().mockResolvedValue(false) } as never,
      { get } as never,
    );

    const plan = await service.today("user-1", "en", "pl");

    expect(get).toHaveBeenCalledWith("en", "A1");
    expect(findProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userCourseId: "course-en" },
      }),
    );
    expect(plan.items[0]).toMatchObject({
      action: "lesson:practice",
      title: "Meeting practice",
      lessonTarget: {
        courseSlug: "en-work",
        moduleSlug: "meetings",
        lessonSlug: "practice",
      },
    });
  });

  it("uses today's course events to reduce the remaining daily plan", async () => {
    const findMany = vi.fn().mockResolvedValue([
      { name: "lesson_completed", properties: {} },
      { name: "lesson_completed", properties: {} },
      { name: "review_completed", properties: {} },
    ]);
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-1",
          userId: "user-1",
          language: "en",
          dailyMinutes: 15,
          timezone: "UTC",
        }),
      },
      reviewItem: { count: vi.fn().mockResolvedValue(0) },
      lessonProgress: { findMany: vi.fn().mockResolvedValue([]) },
      dailyActivity: { findUnique: vi.fn().mockResolvedValue(null) },
      learningEvent: { findMany },
      translation: { findUnique: vi.fn() },
    };
    const service = new GrowthService(
      prisma as never,
      { isAvailable: vi.fn().mockResolvedValue(false) } as never,
      { get: vi.fn().mockResolvedValue([]) } as never,
    );

    const plan = await service.today("user-1", "en", "pl");

    expect(plan.completedItems).toBe(3);
    expect(plan.completedMinutes).toBe(12);
    expect(plan.totalMinutes).toBe(3);
    const eventQuery = findMany.mock.calls[0]?.[0] as
      | {
          where: {
            userCourseId: string;
            createdAt: { gte: Date; lt: Date };
          };
        }
      | undefined;
    expect(eventQuery?.where.userCourseId).toBe("course-1");
    expect(eventQuery?.where.createdAt.gte).toBeInstanceOf(Date);
    expect(eventQuery?.where.createdAt.lt).toBeInstanceOf(Date);
  });

  it("provides a scenario-specific opening line for every role-play", async () => {
    const prisma = {
      userCourse: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({
            id: "course-en",
            userId: "user-1",
            language: "en",
            currentLevel: "B2",
          })
          .mockResolvedValueOnce({
            id: "course-th",
            userId: "user-1",
            language: "th",
            currentLevel: "B2",
          }),
      },
    };
    const service = new ConversationService(
      prisma as never,
      {} as never,
      { isAvailable: vi.fn().mockResolvedValue(false) } as never,
      {} as never,
      { AI_DAILY_BUDGET_USD: 8 } as never,
    );

    for (const language of ["en", "th"] as const) {
      const scenarios = await service.listScenarios("user-1", language);
      expect(scenarios.length).toBeGreaterThan(0);
      expect(scenarios.every((scenario) => scenario.openingLine.trim())).toBe(
        true,
      );
      expect(scenarios.every((scenario) => scenario.briefing.trim())).toBe(
        true,
      );
      expect(scenarios.every((scenario) => scenario.learnerRole.trim())).toBe(
        true,
      );
      expect(
        scenarios.every((scenario) => scenario.objectives.length >= 3),
      ).toBe(true);
      expect(
        new Set(scenarios.map((scenario) => scenario.openingLine)).size,
      ).toBe(scenarios.length);
    }
  });

  it("does not expose conversation scenarios above the learner level", async () => {
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-en",
          userId: "user-1",
          language: "en",
          currentLevel: "A2",
        }),
      },
    };
    const service = new ConversationService(
      prisma as never,
      {} as never,
      { isAvailable: vi.fn().mockResolvedValue(false) } as never,
      {} as never,
      { AI_DAILY_BUDGET_USD: 8 } as never,
    );

    const available = await service.listScenarios("user-1", "en");

    expect(available.some((scenario) => scenario.level === "B2")).toBe(false);
    expect(available.some((scenario) => scenario.level === "A2")).toBe(true);
  });

  it("resumes a conversation start with the same request key", async () => {
    const requestKey = "conversation-start:1";
    const requestHash = createHash("sha256")
      .update("en:cafe:important_only")
      .digest("hex");
    const previous = {
      id: "conversation-1",
      userCourseId: "course-1",
      scenarioId: "cafe",
      correctionMode: "important_only",
      level: "A1",
      status: "active" as const,
      messageLimit: 12,
      requestHash,
      messages: [],
    };
    const prisma = {
      userCourse: {
        findUnique: vi.fn().mockResolvedValue({
          id: "course-1",
          userId: "user-1",
          language: "en",
        }),
      },
      aiConversation: { findUnique: vi.fn().mockResolvedValue(previous) },
      aiPromptVersion: { upsert: vi.fn() },
    };
    const service = new ConversationService(
      prisma as never,
      {} as never,
      { requireAvailable: vi.fn().mockResolvedValue(undefined) } as never,
      {} as never,
      { AI_DAILY_BUDGET_USD: 8 } as never,
    );

    const result = await service.startConversation("user-1", {
      language: "en",
      scenarioId: "cafe",
      correctionMode: "important_only",
      idempotencyKey: requestKey,
    });

    expect(result.id).toBe(previous.id);
    expect(prisma.aiPromptVersion.upsert).not.toHaveBeenCalled();
  });

  it("returns a stored turn before charging the plan again", async () => {
    const text = "A coffee, please.";
    const turnKey = "conversation:1:turn:1";
    const prisma = {
      aiConversation: {
        findFirst: vi.fn().mockResolvedValue({
          id: "conversation-1",
          userCourseId: "course-1",
          scenarioId: "cafe",
          correctionMode: "important_only",
          level: "A1",
          status: "active",
          messageLimit: 12,
          userCourse: { userId: "user-1", language: "en" },
          messages: [
            {
              role: "learner",
              turnKey,
              requestHash: createHash("sha256").update(text).digest("hex"),
              text,
              correction: null,
              createdAt: new Date(),
            },
            {
              role: "assistant",
              turnKey,
              requestHash: null,
              text: "Certainly. Anything else?",
              correction: null,
              createdAt: new Date(),
            },
          ],
        }),
      },
    };
    const billing = { assertWithinAiMessageLimit: vi.fn() };
    const release = { requireAvailable: vi.fn().mockResolvedValue(undefined) };
    const service = new ConversationService(
      prisma as never,
      billing as never,
      release as never,
      {} as never,
      { AI_DAILY_BUDGET_USD: 8 } as never,
    );

    const result = await service.sendMessage("user-1", "conversation-1", {
      text,
      idempotencyKey: turnKey,
    });

    expect(result.message.text).toBe("Certainly. Anything else?");
    expect(result.remainingMessages).toBe(11);
    expect(billing.assertWithinAiMessageLimit).not.toHaveBeenCalled();
  });

  const budgetSpentConversation = () => {
    const createMessage = vi.fn();
    const updateConversation = vi.fn();
    const prisma = {
      aiConversation: {
        findFirst: vi.fn().mockResolvedValue({
          id: "conversation-1",
          userCourseId: "course-1",
          scenarioId: "cafe",
          correctionMode: "important_only",
          level: "A1",
          status: "active",
          messageLimit: 12,
          lessonContext: null,
          userCourse: { userId: "user-1", language: "en" },
          messages: [],
        }),
        update: updateConversation,
      },
      aiConversationMessage: { create: createMessage },
      $transaction: vi.fn().mockResolvedValue([]),
    };
    const billing = {
      assertWithinAiMessageLimit: vi.fn().mockResolvedValue(undefined),
      withinDailyAiBudget: vi.fn().mockResolvedValue(false),
    };
    const completeTurnDetailed = vi.fn();
    const transcribe = vi.fn();
    const service = new ConversationService(
      prisma as never,
      billing as never,
      { requireAvailable: vi.fn().mockResolvedValue(undefined) } as never,
      { completeTurnDetailed } as never,
      { AI_DAILY_BUDGET_USD: 8 } as never,
      { transcribe } as never,
    );
    return {
      service,
      billing,
      createMessage,
      updateConversation,
      completeTurnDetailed,
      transcribe,
    };
  };

  it("answers locally at no cost once the daily AI budget is spent", async () => {
    const { service, createMessage, updateConversation, completeTurnDetailed } =
      budgetSpentConversation();

    const result = await service.sendMessage("user-1", "conversation-1", {
      text: "I would like a coffee.",
      idempotencyKey: "conversation:1:message:1",
    });

    expect(result.message.text).not.toBe("");
    expect(result.generatedBy).toBe("fallback");
    expect(completeTurnDetailed).not.toHaveBeenCalled();
    expect(createMessage).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        role: "assistant",
        moderation: expect.objectContaining({
          servedBy: "deterministic-budget-capped",
        }) as unknown,
      }) as unknown,
    });
    expect(updateConversation).toHaveBeenCalledWith({
      where: { id: "conversation-1" },
      data: expect.objectContaining({
        estimatedCostUsd: { increment: 0 },
      }) as unknown,
    });
  });

  it("keeps the learner's plan limit when the daily AI budget is spent", async () => {
    const { service, billing, createMessage } = budgetSpentConversation();
    billing.assertWithinAiMessageLimit.mockRejectedValue(
      new HttpException({ code: "PLAN_LIMIT_REACHED" }, 429),
    );

    await expect(
      service.sendMessage("user-1", "conversation-1", {
        text: "I would like a coffee.",
        idempotencyKey: "conversation:1:message:1",
      }),
    ).rejects.toMatchObject({ status: 429 });
    expect(createMessage).not.toHaveBeenCalled();
  });

  it("does not transcribe voice once the daily AI budget is spent", async () => {
    const { service, transcribe } = budgetSpentConversation();

    await expect(
      service.sendVoiceMessage("user-1", "conversation-1", {
        audioBase64: "YWJj",
        mimeType: "audio/m4a",
        idempotencyKey: "conversation:1:voice:1",
      }),
    ).rejects.toMatchObject({
      response: { code: "VOICE_TRANSCRIPTION_BUDGET_REACHED" },
    });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("does not transcribe a retried voice turn twice", async () => {
    const text = "I cannot log in.";
    const turnKey = "conversation:1:voice:1";
    const messages = [
      {
        role: "learner",
        turnKey,
        requestHash: createHash("sha256").update(text).digest("hex"),
        text,
        correction: null,
        createdAt: new Date(),
      },
      {
        role: "assistant",
        turnKey,
        requestHash: null,
        text: "What error message do you see?",
        correction: null,
        createdAt: new Date(),
      },
    ];
    const prisma = {
      aiConversation: {
        findFirst: vi.fn().mockResolvedValue({
          id: "conversation-1",
          userCourseId: "course-1",
          scenarioId: "it-support-a1",
          correctionMode: "important_only",
          level: "A1",
          status: "active",
          messageLimit: 12,
          userCourse: { userId: "user-1", language: "en" },
          messages,
        }),
      },
    };
    const transcribe = vi.fn();
    const service = new ConversationService(
      prisma as never,
      { assertWithinAiMessageLimit: vi.fn() } as never,
      { requireAvailable: vi.fn().mockResolvedValue(undefined) } as never,
      {} as never,
      { AI_DAILY_BUDGET_USD: 8 } as never,
      { transcribe } as never,
    );

    const result = await service.sendVoiceMessage("user-1", "conversation-1", {
      audioBase64: "YWJj",
      mimeType: "audio/m4a",
      idempotencyKey: turnKey,
    });

    expect(result.transcript).toBe(text);
    expect(result.turn.message.text).toBe("What error message do you see?");
    expect(transcribe).not.toHaveBeenCalled();
  });
});
