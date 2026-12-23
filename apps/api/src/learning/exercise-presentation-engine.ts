import { createHash } from "node:crypto";

import type { LearningSessionResponse } from "@shellty/api-contracts";

import { isRecord } from "../core/type-guards";
import { textOptions } from "./exercise-content";

export const listeningSentence = (prompt: string): string =>
  prompt.replace(/^\s*(?:listen|odsłuchaj|ฟัง)\s*:\s*/iu, "").trim();

export function compactPromptTranslation(
  source: string,
  translation?: string,
): string | undefined {
  if (!translation || translation === source) return undefined;
  let compact = translation;
  const quotedMatches = [
    ...translation.matchAll(/"([^"]+)"/g),
    ...translation.matchAll(/[\u201c\u201e]([^\u201d]+)\u201d/g),
    ...translation.matchAll(/'([^']+)'/g),
  ];
  for (const match of quotedMatches) {
    const quoted = match[1];
    const matchIndex = match.index ?? 0;
    const beforeQuote = translation.slice(0, matchIndex).trimEnd();
    const afterQuote = translation.slice(matchIndex + match[0].length).trim();
    const isTrailingExample =
      beforeQuote.endsWith(":") && /^[.!?]?$/.test(afterQuote);
    if (
      quoted &&
      isTrailingExample &&
      source
        .normalize("NFKC")
        .toLocaleLowerCase()
        .includes(quoted.normalize("NFKC").toLocaleLowerCase())
    )
      compact = compact.replace(match[0], "");
  }
  compact = compact
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/[:;,]\s*[.!?]?$/g, "")
    .trim();
  return compact.length >= 3 ? compact : undefined;
}

export function matchingChoices(
  exerciseId: string,
  optionsValue: unknown,
  answerValue: unknown,
): LearningSessionResponse["exercises"][number]["matching"] | undefined {
  if (
    !Array.isArray(optionsValue) ||
    !isRecord(answerValue) ||
    !isRecord(answerValue["pairs"])
  )
    return undefined;
  const entries = Object.entries(answerValue["pairs"]).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  if (entries.length === 0) return undefined;
  const optionText = new Map(
    textOptions(optionsValue).map((option) => [option.id, option.text]),
  );
  const choice = (id: string) => ({ id, text: optionText.get(id) ?? id });
  const rank = (id: string) =>
    [...`${exerciseId}:${id}`].reduce(
      (total, character) => (total * 31 + character.charCodeAt(0)) >>> 0,
      0,
    );
  const rightIds = [...new Set(entries.map(([, right]) => right))];
  return {
    left: entries.map(([left]) => choice(left)),
    right: rightIds
      .map(choice)
      .sort((left, right) => rank(left.id) - rank(right.id)),
  };
}

export function presentationOptions(
  sessionId: string,
  exerciseId: string,
  options: unknown,
  avoidSourceOrder = false,
): Array<{ id: string; text: string }> {
  const parsed = textOptions(options);
  const rank = (id: string) =>
    createHash("sha256")
      .update(`${sessionId}:${exerciseId}:${id}`)
      .digest()
      .readUInt32BE(0);
  const sourceIds = parsed.map((option) => option.id);
  parsed.sort((left, right) => rank(left.id) - rank(right.id));
  if (
    avoidSourceOrder &&
    parsed.length > 1 &&
    parsed.every((option, index) => option.id === sourceIds[index])
  )
    parsed.push(parsed.shift()!);
  return parsed;
}
