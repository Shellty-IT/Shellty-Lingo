import { describe, expect, it } from "vitest";

import {
  conversationCorrection,
  conversationTurn,
  levelAtOrBelow,
  servedBy,
} from "./conversation-engine";

describe("conversation engine", () => {
  it("ignores corrections that change nothing or are incomplete", () => {
    const correction = {
      original: "I wants tea",
      corrected: "I want tea",
      explanation: "Use want with I.",
    };
    expect(conversationCorrection(correction)).toEqual(correction);
    expect(
      conversationCorrection({ ...correction, corrected: " i  WANTS tea " }),
    ).toBeUndefined();
    expect(
      conversationCorrection({ original: "a", corrected: "b" }),
    ).toBeUndefined();
  });

  it("marks deterministic turns as fallback and never reports a negative limit", () => {
    expect(conversationTurn("Hi", null, 2, 3, servedBy(null))).toMatchObject({
      generatedBy: "fallback",
      remainingMessages: 0,
    });
    expect(
      conversationTurn("Hi", null, 2, 1, servedBy({ servedBy: "gemini" })),
    ).toMatchObject({ generatedBy: "ai", remainingMessages: 1 });
  });

  it("compares scenario and learner levels", () => {
    expect(levelAtOrBelow("A2", "B1")).toBe(true);
    expect(levelAtOrBelow("C1", "B2")).toBe(false);
  });
});
