import { describe, expect, it } from "vitest";

import {
  acceptedAnswers,
  localizedOptions,
  orderingSentence,
  textOptions,
} from "./exercise-content";

const options = [
  { id: "a", text: "Hello", hidden: true },
  { id: "b", text: "world" },
  { id: "c", text: "!" },
];

describe("exercise content", () => {
  it("keeps only well-formed options and drops private fields", () => {
    expect(textOptions([...options, { id: 1, text: "x" }, null])).toEqual([
      { id: "a", text: "Hello" },
      { id: "b", text: "world" },
      { id: "c", text: "!" },
    ]);
    expect(textOptions({ id: "a" })).toEqual([]);
  });

  it("uses translated options only when they cover the same identifiers", () => {
    const translated = [
      { id: "a", text: "Cześć" },
      { id: "b", text: "świecie" },
      { id: "c", text: "!" },
    ];
    expect(localizedOptions(options, JSON.stringify(translated))).toEqual(
      translated,
    );
    expect(localizedOptions(options, JSON.stringify(translated.slice(1)))).toBe(
      options,
    );
    expect(localizedOptions(options, "{broken")).toBe(options);
  });

  it("reads accepted answers before the single correct answer", () => {
    expect(acceptedAnswers({ accepted: ["one", 2], correct: "two" })).toEqual([
      "one",
    ]);
    expect(acceptedAnswers({ correct: "two" })).toEqual(["two"]);
    expect(acceptedAnswers(null)).toEqual([]);
  });

  it("joins ordered parts without a space before punctuation", () => {
    expect(orderingSentence(options, { correct: ["a", "b", "c"] })).toBe(
      "Hello world!",
    );
  });
});
