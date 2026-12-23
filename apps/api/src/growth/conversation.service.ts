import { createHash } from "node:crypto";

import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { ApiEnvironment } from "@shellty/config";
import type {
  ConversationScenario,
  ConversationSessionResponse,
  ConversationSummary,
  CorrectionMode,
  CourseLanguage,
  VoiceConversationTurnResponse,
} from "@shellty/api-contracts";

import { AI_COST_PER_TOKEN_USD } from "../ai/ai-cost";
import {
  CONVERSATION_AI_PROVIDER,
  type AiTurnOutcome,
  type CompositeAiProvider,
} from "../ai/ai-fallback-provider";
import {
  AiCircuitBreaker,
  DeterministicLearningProvider,
  assertAiResult,
  moderateText,
  normalizedCorrectionText,
  type AiTurnRequest,
} from "../ai/ai-provider";
import {
  SPEECH_AI_PROVIDER,
  type CompositeSpeechProvider,
  type SpeechTranscriptionRequest,
} from "../ai/ai-speech-provider";
import { BillingService } from "../billing/billing.service";
import { API_ENVIRONMENT } from "../core/app-logger";
import { PrismaService } from "../core/prisma.service";
import {
  parseIdempotencyKey,
  parseLanguage,
  parseLocale,
} from "../core/request-input";
import { isRecord } from "../core/type-guards";
import { requireUserCourse } from "../core/user-course";
import type { Prisma } from "../generated/prisma/client";
import { ReleaseService } from "../release/release.service";
import {
  conversationCorrection,
  conversationLesson,
  conversationSession,
  conversationTurn,
  learnerMessageCount,
  levelAtOrBelow,
  servedBy,
} from "./conversation-engine";
import { conversationScenarios } from "./conversation-scenarios";
import {
  INFORMATION_GAP_ID,
  informationGapScenarios,
  publicScenario,
} from "./information-gap";
import { lockActivityCourse, recordMotivation } from "./motivation";

const correctionModes = new Set<CorrectionMode>([
  "after_each_message",
  "important_only",
  "after_conversation",
  "no_corrections",
]);

const voiceMimeTypes = new Set<SpeechTranscriptionRequest["mimeType"]>([
  "audio/m4a",
  "audio/mp4",
  "audio/webm",
  "audio/wav",
  "audio/3gpp",
]);

const summaryCopy = {
  pl: {
    correctionHeadline: "Dobra praktyka — zwróć uwagę na wskazane formy.",
    fluentHeadline: "Rozmowa ukończona płynnie.",
    strengths: ["Utrzymanie rozmowy", "Reakcja zgodna ze scenariuszem"],
    enRecommendation:
      "Powtórz nowe zwroty jutro i spróbuj dłuższej odpowiedzi.",
    thRecommendation:
      "Powtórz partykuły grzecznościowe i wykonaj trening tonów.",
  },
  en: {
    correctionHeadline: "Good practice — review the highlighted forms.",
    fluentHeadline: "Conversation completed smoothly.",
    strengths: ["Keeping the conversation going", "Responding to the scenario"],
    enRecommendation:
      "Review the new phrases tomorrow and try a longer answer.",
    thRecommendation: "Review polite particles and complete a tone exercise.",
  },
  th: {
    correctionHeadline: "ฝึกได้ดี ลองทบทวนรูปประโยคที่แนะนำ",
    fluentHeadline: "จบบทสนทนาได้อย่างราบรื่น",
    strengths: ["สนทนาต่อเนื่อง", "ตอบได้ตรงกับสถานการณ์"],
    enRecommendation: "ทบทวนวลีใหม่พรุ่งนี้และลองตอบให้ยาวขึ้น",
    thRecommendation: "ทบทวนคำลงท้ายสุภาพและฝึกเสียงวรรณยุกต์",
  },
} as const;

const findScenario = (
  language: CourseLanguage,
  id?: string,
): ConversationScenario | undefined =>
  [...conversationScenarios[language], informationGapScenarios[language]].find(
    (item) => item.id === id,
  );

@Injectable()
export class ConversationService {
  private readonly budgetFallback = new DeterministicLearningProvider();
  private readonly breaker = new AiCircuitBreaker();

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
    private readonly release: ReleaseService,
    @Inject(CONVERSATION_AI_PROVIDER)
    private readonly provider: CompositeAiProvider,
    @Inject(API_ENVIRONMENT)
    private readonly environment: ApiEnvironment,
    @Optional()
    @Inject(SPEECH_AI_PROVIDER)
    private readonly speechProvider?: CompositeSpeechProvider,
  ) {}

  async listScenarios(
    userId: string,
    languageValue?: string,
  ): Promise<ConversationScenario[]> {
    const language = parseLanguage(languageValue);
    const course = await requireUserCourse(this.prisma, userId, language);
    const pilot = await this.release.isAvailable(userId, "information_gap");
    return [
      ...conversationScenarios[language],
      ...(pilot ? [informationGapScenarios[language]] : []),
    ]
      .filter((scenario) => levelAtOrBelow(scenario.level, course.currentLevel))
      .map(publicScenario);
  }

  async startConversation(
    userId: string,
    body: {
      language?: string;
      scenarioId?: string;
      correctionMode?: string;
      idempotencyKey?: string;
      lessonSessionId?: string;
    },
  ): Promise<ConversationSessionResponse> {
    await this.release.requireAvailable(userId, "ai_conversations");
    const language = parseLanguage(body.language);
    const scenario = findScenario(language, body.scenarioId);
    if (!scenario)
      throw new BadRequestException({
        code: "UNKNOWN_SCENARIO",
        message: "Unknown conversation scenario.",
      });
    if (scenario.id === INFORMATION_GAP_ID)
      await this.release.requireAvailable(userId, "information_gap");
    if (!correctionModes.has(body.correctionMode as CorrectionMode))
      throw new BadRequestException({
        code: "INVALID_CORRECTION_MODE",
        message: "Unknown correction mode.",
      });
    const idempotencyKey = parseIdempotencyKey(body.idempotencyKey);
    const course = await requireUserCourse(this.prisma, userId, language);
    let lessonContext: { title: string; goal: string } | undefined;
    if (body.lessonSessionId !== undefined) {
      if (
        typeof body.lessonSessionId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          body.lessonSessionId,
        )
      )
        throw new BadRequestException("Invalid lesson session.");
      const lessonSession = await this.prisma.learningSession.findFirst({
        where: {
          id: body.lessonSessionId,
          userCourseId: course.id,
          kind: "lesson",
          status: "completed",
          lesson: { module: { course: { level: course.currentLevel } } },
        },
        include: { contentRevision: true },
      });
      if (!lessonSession?.contentRevision)
        throw new NotFoundException("Completed lesson not found.");
      lessonContext = {
        title: lessonSession.contentRevision.title,
        goal:
          lessonSession.contentRevision.summary ??
          lessonSession.contentRevision.title,
      };
    }
    if (!levelAtOrBelow(scenario.level, course.currentLevel))
      throw new BadRequestException({
        code: "SCENARIO_ABOVE_LEVEL",
        message: "This scenario is above the learner's current level.",
      });
    const hash = createHash("sha256")
      .update(
        `${language}:${scenario.id}:${body.correctionMode}${body.lessonSessionId ? `:${body.lessonSessionId}` : ""}`,
      )
      .digest("hex");
    const previous = await this.prisma.aiConversation.findUnique({
      where: {
        userCourseId_idempotencyKey: {
          userCourseId: course.id,
          idempotencyKey,
        },
      },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (previous) {
      if (previous.requestHash !== hash)
        throw new BadRequestException({
          code: "IDEMPOTENCY_KEY_REUSED",
          message: "Idempotency key was reused for another conversation.",
        });
      return conversationSession(previous, scenario);
    }
    const prompt = await this.prisma.aiPromptVersion.upsert({
      where: { key_version: { key: "conversation-coach", version: 4 } },
      update: { active: true },
      create: {
        key: "conversation-coach",
        version: 4,
        active: true,
        systemPrompt:
          "Teach through a context-grounded role-play. React to the learner, avoid repeated questions and return a validated teaching turn.",
        responseSchema: {
          version: 3,
          required: ["text", "inputTokens", "outputTokens"],
        },
      },
    });
    const conversation = await this.prisma.aiConversation.create({
      data: {
        userCourseId: course.id,
        idempotencyKey,
        requestHash: hash,
        promptVersionId: prompt.id,
        scenarioId: scenario.id,
        correctionMode: body.correctionMode!,
        level: course.currentLevel,
        ...(lessonContext ? { lessonContext } : {}),
      },
      include: { messages: true },
    });
    return conversationSession(conversation, scenario);
  }

  async conversation(
    userId: string,
    id: string,
  ): Promise<ConversationSessionResponse> {
    const conversation = await this.ownedConversation(userId, id);
    return conversationSession(
      conversation,
      this.scenario(conversation.userCourse.language, conversation.scenarioId),
    );
  }

  async sendMessage(
    userId: string,
    id: string,
    input: { text?: string; idempotencyKey?: string },
  ) {
    await this.release.requireAvailable(userId, "ai_conversations");
    const text = input.text?.trim();
    if (!text || text.length > 800)
      throw new BadRequestException({
        code: "INVALID_CONVERSATION_MESSAGE",
        message: "Message must contain 1–800 characters.",
      });
    const turnKey = parseIdempotencyKey(input.idempotencyKey);
    const hash = createHash("sha256").update(text).digest("hex");
    const moderation = moderateText(text);
    if (!moderation.allowed)
      throw new BadRequestException({
        code: "MESSAGE_BLOCKED",
        message: "Message was blocked by safety rules.",
      });
    if (!this.breaker.canRequest())
      throw new ServiceUnavailableException({
        code: "AI_TEMPORARILY_UNAVAILABLE",
        message: "Conversation service is cooling down.",
      });
    const conversation = await this.ownedConversation(userId, id);
    const previousLearner = conversation.messages.find(
      (message) => message.role === "learner" && message.turnKey === turnKey,
    );
    if (previousLearner) {
      if (previousLearner.requestHash !== hash)
        throw new BadRequestException({
          code: "IDEMPOTENCY_KEY_REUSED",
          message: "Idempotency key was reused for a different message.",
        });
      const previousAssistant = conversation.messages.find(
        (message) =>
          message.role === "assistant" && message.turnKey === turnKey,
      );
      if (!previousAssistant)
        throw new ServiceUnavailableException({
          code: "CONVERSATION_TURN_INCOMPLETE",
          message: "The previous conversation turn is still being recovered.",
        });
      return conversationTurn(
        previousAssistant.text,
        previousAssistant.correction,
        conversation.messageLimit,
        learnerMessageCount(conversation.messages),
        servedBy(previousAssistant.moderation),
      );
    }
    if (conversation.status !== "active")
      throw new BadRequestException({
        code: "CONVERSATION_NOT_ACTIVE",
        message: "Conversation is not active.",
      });
    const learnerCount = learnerMessageCount(conversation.messages);
    if (learnerCount >= conversation.messageLimit)
      throw new HttpException(
        "Conversation message limit reached.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    await this.billing.assertWithinAiMessageLimit(userId);
    const scenario = this.scenario(
      conversation.userCourse.language,
      conversation.scenarioId,
    );
    if (scenario.id === INFORMATION_GAP_ID)
      await this.release.requireAvailable(userId, "information_gap");
    const lesson = conversationLesson(conversation.lessonContext);
    const turnRequest: AiTurnRequest = {
      language: parseLanguage(conversation.userCourse.language),
      level: conversation.level,
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      scenarioGoal: lesson
        ? `${scenario.description}\nApply this completed lesson in the role-play: ${lesson.title}. ${lesson.goal}`
        : scenario.description,
      scenarioBriefing: scenario.briefing,
      learnerRole: scenario.learnerRole,
      objectives: scenario.objectives,
      role: scenario.role,
      correctionMode: conversation.correctionMode as CorrectionMode,
      learnerText: text,
      recentMessages: [
        { role: "assistant" as const, text: scenario.openingLine },
        ...conversation.messages.map((message) => ({
          role: message.role,
          text: message.text,
        })),
      ],
    };
    // Kill switch: once the daily AI budget is spent, keep serving lessons on the
    // deterministic fallback instead of billing another remote call (docs/engineering-guidelines.md §13).
    const withinBudget = await this.billing.withinDailyAiBudget();
    // The breaker guards the provider chain only. Persistence and moderation
    // failures below must not open it: this breaker is shared by every caller,
    // so counting a database outage as an AI outage would take conversations
    // down for all learners (docs/engineering-guidelines.md §7).
    let outcome: AiTurnOutcome;
    try {
      outcome = withinBudget
        ? await this.provider.completeTurnDetailed(turnRequest)
        : {
            result: await this.budgetFallback.completeTurn(turnRequest),
            servedBy: "deterministic-budget-capped",
          };
      assertAiResult(outcome.result);
      this.breaker.success();
    } catch (error) {
      this.breaker.failure();
      throw error;
    }
    const result = assertAiResult(outcome.result);
    const remoteTurn = !outcome.servedBy.startsWith("deterministic");
    if (
      result.correction &&
      normalizedCorrectionText(result.correction.original) !==
        normalizedCorrectionText(text)
    )
      result.correction = undefined;
    const outputModeration = moderateText(result.text);
    if (!outputModeration.allowed)
      throw new ServiceUnavailableException({
        code: "AI_OUTPUT_BLOCKED",
        message: "The generated reply did not pass safety rules.",
      });
    await this.prisma.$transaction([
      this.prisma.aiConversationMessage.create({
        data: {
          conversationId: id,
          role: "learner",
          turnKey,
          requestHash: hash,
          text,
          moderation,
          inputTokens: result.inputTokens,
        },
      }),
      this.prisma.aiConversationMessage.create({
        data: {
          conversationId: id,
          role: "assistant",
          turnKey,
          text: result.text,
          correction: result.correction ?? undefined,
          moderation: { ...outputModeration, servedBy: outcome.servedBy },
          outputTokens: result.outputTokens,
        },
      }),
      this.prisma.aiConversation.update({
        where: { id },
        data: {
          inputTokens: { increment: result.inputTokens },
          outputTokens: { increment: result.outputTokens },
          estimatedCostUsd: {
            increment:
              (remoteTurn ? result.inputTokens + result.outputTokens : 0) *
              AI_COST_PER_TOKEN_USD,
          },
        },
      }),
    ]);
    return conversationTurn(
      result.text,
      result.correction,
      conversation.messageLimit,
      learnerCount + 1,
      outcome.servedBy,
    );
  }

  async sendVoiceMessage(
    userId: string,
    id: string,
    input: {
      audioBase64?: string;
      mimeType?: string;
      idempotencyKey?: string;
    },
  ): Promise<VoiceConversationTurnResponse> {
    await this.release.requireAvailable(userId, "async_speaking");
    await this.release.requireAvailable(userId, "ai_conversations");
    if (!this.speechProvider)
      throw new ServiceUnavailableException({
        code: "VOICE_TRANSCRIPTION_UNAVAILABLE",
        message: "Voice transcription is temporarily unavailable.",
      });
    const mimeType = input.mimeType as SpeechTranscriptionRequest["mimeType"];
    const audioBase64 = input.audioBase64?.trim();
    const turnKey = parseIdempotencyKey(input.idempotencyKey);
    if (
      !audioBase64 ||
      !voiceMimeTypes.has(mimeType) ||
      audioBase64.length > 2_100_000 ||
      !/^[a-zA-Z0-9+/]+={0,2}$/.test(audioBase64)
    )
      throw new BadRequestException({
        code: "INVALID_VOICE_MESSAGE",
        message: "Send a supported recording up to 1.5 MB.",
      });
    const conversation = await this.ownedConversation(userId, id);
    const previousLearner = conversation.messages.find(
      (message) => message.role === "learner" && message.turnKey === turnKey,
    );
    if (previousLearner) {
      const turn = await this.sendMessage(userId, id, {
        text: previousLearner.text,
        idempotencyKey: turnKey,
      });
      return {
        transcript: previousLearner.text,
        assessment: { status: "understood" },
        turn,
      };
    }
    if (conversation.status !== "active")
      throw new BadRequestException({
        code: "CONVERSATION_NOT_ACTIVE",
        message: "Conversation is not active.",
      });
    if (learnerMessageCount(conversation.messages) >= conversation.messageLimit)
      throw new HttpException(
        "Conversation message limit reached.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    await this.billing.assertWithinAiMessageLimit(userId);
    if (!(await this.billing.withinDailyAiBudget()))
      throw new ServiceUnavailableException({
        code: "VOICE_TRANSCRIPTION_BUDGET_REACHED",
        message:
          "Voice transcription is unavailable until the AI budget resets.",
      });
    const transcription = await this.speechProvider.transcribe({
      language: parseLanguage(conversation.userCourse.language),
      mimeType,
      audioBase64,
    });
    if (
      transcription.confidence !== undefined &&
      transcription.confidence < 0.35
    )
      throw new BadRequestException({
        code: "VOICE_NOT_UNDERSTOOD",
        message: "The recording was not clear enough to transcribe reliably.",
      });
    const text = transcription.text;
    const turn = await this.sendMessage(userId, id, {
      text,
      idempotencyKey: turnKey,
    });
    // At 128 kb/s (the mobile recording preset), byte size gives a stable,
    // conservative duration estimate without persisting learner audio.
    const estimatedMinutes =
      (Buffer.byteLength(audioBase64, "base64") * 8) / 128_000 / 60;
    const speechCostUsd =
      estimatedMinutes *
      (this.environment.AI_SPEECH_COST_PER_MINUTE_USD ?? 0.006);
    await this.prisma.$transaction([
      this.prisma.aiConversationMessage.update({
        where: {
          conversationId_role_turnKey: {
            conversationId: id,
            role: "learner",
            turnKey,
          },
        },
        data: { speechCostUsd },
      }),
      this.prisma.aiConversation.update({
        where: { id },
        data: { estimatedCostUsd: { increment: speechCostUsd } },
      }),
    ]);
    return {
      transcript: text,
      assessment: {
        status:
          transcription.confidence !== undefined &&
          transcription.confidence < 0.65
            ? "needs_attention"
            : "understood",
        ...(transcription.confidence === undefined
          ? {}
          : { confidence: transcription.confidence }),
      },
      turn,
    };
  }

  async completeConversation(
    userId: string,
    id: string,
    localeValue = "en",
  ): Promise<ConversationSummary> {
    const locale = parseLocale(localeValue);
    const copy = summaryCopy[locale];
    const conversation = await this.ownedConversation(userId, id);
    if (conversation.status === "completed" && conversation.summary)
      return conversation.summary as unknown as ConversationSummary;
    if (conversation.status !== "active")
      throw new BadRequestException({
        code: "CONVERSATION_NOT_ACTIVE",
        message: "Conversation cannot be completed.",
      });
    const learnerTurns = learnerMessageCount(conversation.messages);
    if (!learnerTurns)
      throw new BadRequestException({
        code: "CONVERSATION_EMPTY",
        message: "Send at least one message first.",
      });
    const corrections = conversation.messages
      .map((message) => conversationCorrection(message.correction))
      .filter((item): item is ConversationSummary["corrections"][number] =>
        Boolean(item),
      );
    const summary: ConversationSummary = {
      conversationId: id,
      headline: corrections.length
        ? copy.correctionHeadline
        : copy.fluentHeadline,
      strengths: [...copy.strengths],
      corrections: corrections.slice(0, 3),
      newWords: [],
      recommendation:
        conversation.userCourse.language === "th"
          ? copy.thRecommendation
          : copy.enRecommendation,
    };
    const completedAt = new Date();
    const transitioned = await this.prisma.$transaction(async (transaction) => {
      const course = await lockActivityCourse(
        transaction,
        conversation.userCourseId,
      );
      const updated = await transaction.aiConversation.updateMany({
        where: { id, status: "active" },
        data: {
          status: "completed",
          completedAt,
          summary: summary as unknown as Prisma.InputJsonValue,
        },
      });
      if (updated.count !== 1) return false;
      const xp = await recordMotivation(
        transaction,
        course,
        {
          kind: "conversation",
          id,
          learnerTurns,
        },
        completedAt,
      );
      if (xp > 0) {
        summary.xpEarned = xp;
        await transaction.aiConversation.update({
          where: { id },
          data: { summary: summary as unknown as Prisma.InputJsonValue },
        });
      }
      await transaction.learningEvent.create({
        data: {
          userId,
          userCourseId: conversation.userCourseId,
          name: "conversation_completed",
          properties: { conversationId: id },
        },
      });
      return true;
    });
    if (!transitioned) {
      const current = await this.ownedConversation(userId, id);
      if (current.status === "completed" && current.summary)
        return current.summary as unknown as ConversationSummary;
      throw new ServiceUnavailableException({
        code: "CONVERSATION_COMPLETION_CONFLICT",
        message: "Conversation completion conflicted.",
      });
    }
    return summary;
  }

  async saveConversationCorrection(
    userId: string,
    id: string,
    indexValue: string,
  ) {
    if (!/^(0|[1-9]\d*)$/.test(indexValue))
      throw new BadRequestException("Invalid correction.");
    const conversation = await this.ownedConversation(userId, id);
    const summary = conversation.summary;
    if (
      conversation.status !== "completed" ||
      !isRecord(summary) ||
      !Array.isArray(summary.corrections)
    )
      throw new BadRequestException("Complete the conversation first.");
    const correction = conversationCorrection(
      summary.corrections[Number(indexValue)],
    );
    if (!correction) throw new NotFoundException("Correction not found.");
    const correctionHash = createHash("sha256")
      .update(
        JSON.stringify([
          normalizedCorrectionText(correction.original),
          normalizedCorrectionText(correction.corrected),
        ]),
      )
      .digest("hex");
    const sourceKey = `conversation:${conversation.level}:${correctionHash}`;
    const key = { userCourseId: conversation.userCourseId, sourceKey };
    await this.prisma.reviewItem.createMany({
      data: {
        ...key,
        level:
          conversation.level as Prisma.ReviewItemUncheckedCreateInput["level"],
        sourceText: correction.original,
        translation: correction.corrected,
        explanation: correction.explanation,
        context: this.scenario(
          conversation.userCourse.language,
          conversation.scenarioId,
        ).title,
      },
      skipDuplicates: true,
    });
    return this.prisma.reviewItem.findUniqueOrThrow({
      where: { userCourseId_sourceKey: key },
      select: { id: true },
    });
  }

  async reportConversation(
    userId: string,
    id: string,
    body: { reason?: string; details?: string },
  ) {
    await this.ownedConversation(userId, id);
    if (!body.reason)
      throw new BadRequestException({
        code: "INVALID_REPORT_REASON",
        message: "Report reason is required.",
      });
    return this.prisma.conversationReport.create({
      data: {
        conversationId: id,
        reporterId: userId,
        reason: body.reason.slice(0, 80),
        details: body.details?.slice(0, 2000),
      },
      select: { id: true, status: true, createdAt: true },
    });
  }

  private scenario(languageValue: string, id: string): ConversationScenario {
    const language = parseLanguage(languageValue);
    const scenario = findScenario(language, id);
    if (!scenario)
      throw new NotFoundException({
        code: "SCENARIO_NOT_FOUND",
        message: "Scenario not found.",
      });
    return scenario;
  }

  private async ownedConversation(userId: string, id: string) {
    const conversation = await this.prisma.aiConversation.findFirst({
      where: { id, userCourse: { userId } },
      include: {
        messages: { orderBy: { createdAt: "asc" } },
        userCourse: true,
      },
    });
    if (!conversation)
      throw new NotFoundException({
        code: "CONVERSATION_NOT_FOUND",
        message: "Conversation not found.",
      });
    return conversation;
  }
}
