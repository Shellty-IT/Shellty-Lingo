import { isRecord } from "../core/type-guards";

export type TextOption = { id: string; text: string };

export const isTextOption = (
  value: unknown,
): value is TextOption & Record<string, unknown> =>
  isRecord(value) &&
  typeof value["id"] === "string" &&
  typeof value["text"] === "string";

export const textOptions = (value: unknown): TextOption[] =>
  Array.isArray(value)
    ? value.filter(isTextOption).map(({ id, text }) => ({ id, text }))
    : [];

export const textValues = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

export const localizedOptions = (
  options: unknown,
  serializedTranslation?: string,
): unknown => {
  if (!serializedTranslation || !Array.isArray(options)) return options;
  try {
    const base = textOptions(options);
    const localized = textOptions(JSON.parse(serializedTranslation));
    const baseIds = new Set(base.map((option) => option.id));
    return localized.length === base.length &&
      localized.every((option) => baseIds.has(option.id))
      ? localized
      : options;
  } catch {
    return options;
  }
};

export const acceptedAnswers = (value: unknown): string[] => {
  const answer = isRecord(value) ? value : {};
  if (Array.isArray(answer["accepted"])) return textValues(answer["accepted"]);
  return typeof answer["correct"] === "string" ? [answer["correct"]] : [];
};

export const orderingSentence = (options: unknown, answer: unknown): string => {
  const optionById = new Map(
    textOptions(options).map((option) => [option.id, option.text]),
  );
  return textValues(isRecord(answer) ? answer["correct"] : undefined)
    .map((id) => optionById.get(id) ?? "")
    .filter(Boolean)
    .join(" ")
    .replace(/\s+([,.;!?])/gu, "$1")
    .trim();
};
