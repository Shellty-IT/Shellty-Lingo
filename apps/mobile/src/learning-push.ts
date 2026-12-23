import type { CourseLanguage } from "@shellty/api-contracts";

export type LearningPushTarget = {
  language: CourseLanguage;
  action: "reviews" | "today";
};

export function registerLearningPush(): Promise<string | undefined> {
  return Promise.resolve(undefined);
}

export const revokeLearningPush: (token: string) => Promise<void> = () =>
  Promise.resolve();

export const watchLearningPush: (
  userId: string,
  open: (target: LearningPushTarget) => void,
) => () => void = () => () => undefined;
