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
  type ChatMessage,
} from "./ai-prompt";
import { withRetry } from "./ai-http";
import {
  requestGroq,
  strictJsonSchema,
  type AiModelConfig,
} from "./ai-model-client";

const turnSchema = strictJsonSchema("language_tutor_turn", {
  text: { type: "string", minLength: 1, maxLength: 1000 },
  correction: {
    anyOf: [
      { type: "null" },
      {
        type: "object",
        additionalProperties: false,
        required: ["original", "corrected", "explanation"],
        properties: {
          original: { type: "string", maxLength: 1200 },
          corrected: { type: "string", maxLength: 1200 },
          explanation: { type: "string", maxLength: 2000 },
        },
      },
    ],
  },
});

/** Groq adapter using the OpenAI-compatible chat completions API. */
export class GroqProvider implements AiProvider {
  readonly name = "groq";

  constructor(private readonly config: AiModelConfig) {}

  async completeTurn(request: AiTurnRequest): Promise<AiTurnResult> {
    const history = conversationHistory(request).map(
      (message: ChatMessage) => ({
        role: message.role,
        content: message.text,
      }),
    );
    if (history[0]?.role === "assistant")
      history.unshift({
        role: "user",
        content:
          "Start the role-play now with the opening line in the next message.",
      });
    const messages: Array<{ role: string; content: string }> = [
      { role: "system", content: conversationSystemPrompt(request) },
      ...history,
    ];

    return withRetry(async () => {
      const reply = await requestGroq(this.config, "Groq", {
        messages,
        temperature: 0.6,
        max_completion_tokens: 768,
        reasoning_effort: "low",
        response_format: turnSchema,
      });
      const turn = parseConversationTurn(reply.content);
      return assertAiResult({
        text: turn.text,
        ...(turn.correction ? { correction: turn.correction } : {}),
        inputTokens:
          reply.inputTokens ??
          estimateTokens(messages.map((message) => message.content).join(" ")),
        outputTokens: reply.outputTokens ?? estimateTokens(turn.text),
        finishReason: reply.truncated ? "length" : "stop",
      });
    }, this.config.maxRetries);
  }
}
