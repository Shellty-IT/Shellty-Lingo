import type {
  ConversationScenario,
  ConversationSessionResponse,
  ConversationSummary,
  ConversationTurnResponse,
  CorrectionMode,
} from "@shellty/api-contracts";

import { normalizedCorrectionText } from "../ai/ai-provider";
import { isRecord } from "../core/type-guards";
import { publicScenario } from "./information-gap";

export function levelAtOrBelow(candidate: string, learner: string): boolean {
  const ranks: Record<string, number> = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5 };
  return (ranks[candidate] ?? 1) <= (ranks[learner] ?? 1);
}

export const learnerMessageCount = (
  messages: Array<{ role: string }>,
): number => messages.filter((message) => message.role === "learner").length;

export const conversationLesson = (
  value: unknown,
): { title: string; goal: string } | undefined =>
  isRecord(value) &&
  typeof value["title"] === "string" &&
  typeof value["goal"] === "string"
    ? { title: value["title"], goal: value["goal"] }
    : undefined;

export function servedBy(moderation: unknown): string {
  const provider = isRecord(moderation) ? moderation["servedBy"] : undefined;
  return typeof provider === "string" ? provider : "deterministic-recovery";
}

export function conversationCorrection(
  value: unknown,
): ConversationSummary["corrections"][number] | undefined {
  if (
    !isRecord(value) ||
    typeof value["original"] !== "string" ||
    typeof value["corrected"] !== "string" ||
    typeof value["explanation"] !== "string" ||
    normalizedCorrectionText(value["original"]) ===
      normalizedCorrectionText(value["corrected"])
  )
    return undefined;
  return {
    original: value["original"],
    corrected: value["corrected"],
    explanation: value["explanation"],
  };
}

export function conversationTurn(
  text: string,
  correction: unknown,
  messageLimit: number,
  learnerCount: number,
  servedBy: string,
): ConversationTurnResponse {
  const validCorrection = conversationCorrection(correction);
  return {
    message: {
      text,
      ...(validCorrection ? { correction: validCorrection } : {}),
    },
    generatedBy: servedBy.startsWith("deterministic") ? "fallback" : "ai",
    chunks: text.match(/.{1,28}(?:\s|$)/g)?.map((chunk) => chunk.trim()) ?? [
      text,
    ],
    remainingMessages: Math.max(0, messageLimit - learnerCount),
  };
}

export function conversationSession(
  conversation: {
    id: string;
    lessonContext?: unknown;
    correctionMode: string;
    status: "active" | "completed" | "blocked";
    messageLimit: number;
    messages: Array<{
      id: string;
      role: "learner" | "assistant";
      text: string;
      correction: unknown;
      createdAt: Date;
    }>;
  },
  scenario: ConversationScenario,
): ConversationSessionResponse {
  const { messages } = conversation;
  const lessonContext = conversationLesson(conversation.lessonContext);
  return {
    id: conversation.id,
    ...(lessonContext ? { lessonContext } : {}),
    scenario: publicScenario(scenario),
    correctionMode: conversation.correctionMode as CorrectionMode,
    status: conversation.status,
    remainingMessages:
      conversation.messageLimit - learnerMessageCount(messages),
    messages: messages.map((message) => ({
      id: message.id,
      role: message.role,
      text: message.text,
      correction: conversationCorrection(message.correction),
      createdAt: message.createdAt.toISOString(),
    })),
  };
}
