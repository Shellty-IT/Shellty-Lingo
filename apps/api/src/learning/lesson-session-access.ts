import type { InterfaceLocale } from "@shellty/api-contracts";

import type { PrismaService } from "../core/prisma.service";
import { notFound } from "../core/request-input";
import { isRecord } from "../core/type-guards";

export const revisionAvailableAtLevel = (
  exercises: Array<{ level: string }>,
  level: string,
): boolean =>
  exercises.length > 0 && exercises.every((item) => item.level === level);

export function requireLessonSession<
  Session extends {
    kind: string;
    userCourse: { userId: string; currentLevel: string };
  },
  Lesson extends { module: { course: { level: string } } },
  Revision extends { exercises: Array<{ level: string }> },
>(
  session:
    | (Session & { lesson: Lesson | null; contentRevision: Revision | null })
    | null,
  userId: string,
) {
  const lesson = session?.lesson;
  const revision = session?.contentRevision;
  if (
    !session ||
    !lesson ||
    !revision ||
    session.kind !== "lesson" ||
    session.userCourse.userId !== userId ||
    session.userCourse.currentLevel !== lesson.module.course.level ||
    !revisionAvailableAtLevel(revision.exercises, lesson.module.course.level)
  )
    throw notFound("LEARNING_SESSION_NOT_FOUND", "Session not found.");
  return { session, lesson, revision };
}

export async function loadLessonSession(
  prisma: PrismaService,
  userId: string,
  sessionId: string,
) {
  return requireLessonSession(
    await prisma.learningSession.findUnique({
      where: { id: sessionId },
      include: {
        userCourse: true,
        lesson: { include: { module: { include: { course: true } } } },
        contentRevision: {
          include: { exercises: { orderBy: { position: "asc" } } },
        },
      },
    }),
    userId,
  );
}

export const sessionLocale = (
  result: unknown,
  fallback: InterfaceLocale = "en",
): InterfaceLocale => {
  const locale = isRecord(result) ? result["interfaceLocale"] : undefined;
  return locale === "en" || locale === "th" || locale === "pl"
    ? locale
    : fallback;
};
