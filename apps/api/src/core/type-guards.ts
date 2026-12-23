export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const hasPrismaCode = (error: unknown, code: string): boolean =>
  isRecord(error) && error["code"] === code;
