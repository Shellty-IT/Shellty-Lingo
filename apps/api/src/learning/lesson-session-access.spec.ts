import { describe, expect, it } from "vitest";

import { requireLessonSession, sessionLocale } from "./lesson-session-access";

const session = {
  kind: "lesson",
  userCourse: { userId: "learner", currentLevel: "A1" },
  lesson: { module: { course: { level: "A1" } } },
  contentRevision: { exercises: [{ level: "A1" }] },
};

describe("lesson session access", () => {
  it("returns the session of its owner", () => {
    expect(requireLessonSession(session, "learner")).toEqual({
      session,
      lesson: session.lesson,
      revision: session.contentRevision,
    });
  });

  it.each([
    ["a missing session", null],
    ["another kind", { ...session, kind: "placement" }],
    [
      "another learner",
      { ...session, userCourse: { ...session.userCourse, userId: "other" } },
    ],
    [
      "a level the learner has left",
      { ...session, userCourse: { ...session.userCourse, currentLevel: "A2" } },
    ],
    ["a removed revision", { ...session, contentRevision: null }],
    [
      "exercises from another level",
      { ...session, contentRevision: { exercises: [{ level: "B1" }] } },
    ],
  ])("hides %s behind the same not-found error", (_, candidate) => {
    expect(() => requireLessonSession(candidate, "learner")).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({
          code: "LEARNING_SESSION_NOT_FOUND",
        }) as unknown,
      }),
    );
  });

  it("falls back when the stored locale is unusable", () => {
    expect(sessionLocale({ interfaceLocale: "th" })).toBe("th");
    expect(sessionLocale({ interfaceLocale: "de" })).toBe("en");
    expect(sessionLocale(null, "pl")).toBe("pl");
  });
});
