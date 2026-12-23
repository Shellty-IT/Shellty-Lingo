import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import type { CourseLanguage, InterfaceLocale } from "@shellty/api-contracts";

const courseLanguages = new Set<CourseLanguage>(["en", "th"]);
const interfaceLocales = new Set<InterfaceLocale>(["pl", "en", "th"]);

export const invalid = (code: string, message: string): BadRequestException =>
  new BadRequestException({ code, message });

export const notFound = (code: string, message: string): NotFoundException =>
  new NotFoundException({ code, message });

export const idempotencyConflict = (): ConflictException =>
  new ConflictException({
    code: "IDEMPOTENCY_KEY_REUSED",
    message: "Idempotency key was already used for another operation.",
  });

export function parseLanguage(value?: string): CourseLanguage {
  if (!courseLanguages.has(value as CourseLanguage))
    throw invalid("INVALID_COURSE_LANGUAGE", "Invalid course language.");
  return value as CourseLanguage;
}

export function parseLocale(value?: string): InterfaceLocale {
  if (!interfaceLocales.has(value as InterfaceLocale))
    throw invalid("INVALID_INTERFACE_LOCALE", "Invalid locale.");
  return value as InterfaceLocale;
}

export function parseIdempotencyKey(value?: string): string {
  const key = value?.trim();
  if (!key || key.length > 100 || !/^[a-zA-Z0-9:_-]+$/.test(key))
    throw invalid("INVALID_IDEMPOTENCY_KEY", "Invalid idempotency key.");
  return key;
}

export function requireField(value: string | undefined, field: string): string {
  const result = value?.trim();
  if (!result) throw invalid("INVALID_LEARNING_INPUT", `${field} is required.`);
  return result;
}
