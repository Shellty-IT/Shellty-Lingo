import {
  assertAiResult,
  type AiProvider,
  type AiTurnRequest,
  type AiTurnResult,
} from "./ai-provider";
import {
  conversationHistory,
  conversationSystemPrompt,
  estimateTokens,
  parseConversationTurn,
} from "./ai-prompt";
import { withRetry } from "./ai-http";
import { requestGemini, type AiModelConfig } from "./ai-model-client";

/** Google Gemini adapter using the Generative Language generateContent API. */
export class GeminiProvider implements AiProvider {
  readonly name = "gemini";

  constructor(private readonly config: AiModelConfig) {}

  async completeTurn(request: AiTurnRequest): Promise<AiTurnResult> {
    // Gemini requires the first turn to be a user turn and roles user/model.
    const contents = geminiContents(request);

    return withRetry(async () => {
      const reply = await requestGemini(this.config, "Gemini", {
        systemInstruction: {
          parts: [{ text: conversationSystemPrompt(request) }],
        },
        contents,
        generationConfig: {
          responseMimeType: "application/json",
          maxOutputTokens: 512,
        },
      });
      const turn = parseConversationTurn(reply.content);
      return assertAiResult({
        text: turn.text,
        ...(turn.correction ? { correction: turn.correction } : {}),
        inputTokens:
          reply.inputTokens ??
          estimateTokens(
            contents
              .flatMap((entry) => entry.parts.map((part) => part.text))
              .join(" "),
          ),
        outputTokens: reply.outputTokens ?? estimateTokens(turn.text),
        finishReason: reply.truncated ? "length" : "stop",
      });
    }, this.config.maxRetries);
  }
}

function geminiContents(
  request: AiTurnRequest,
): Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> {
  const mapped = conversationHistory(request).map((message) => ({
    role: message.role === "assistant" ? ("model" as const) : ("user" as const),
    parts: [{ text: message.text }],
  }));
  // Gemini requires a user turn first. Seed the exchange instead of dropping the
  // tutor's opening line: short learner answers only make sense with that line.
  return mapped[0]?.role === "model"
    ? [
        {
          role: "user" as const,
          parts: [
            {
              text: "Start the role-play now with the opening line shown in the next message.",
            },
          ],
        },
        ...mapped,
      ]
    : mapped;
}
