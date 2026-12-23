import type { CourseLanguage } from "@shellty/api-contracts";

import type { PrismaService } from "./prisma.service";
import { notFound } from "./request-input";

export async function requireUserCourse(
  prisma: PrismaService,
  userId: string,
  language: CourseLanguage,
) {
  const course = await prisma.userCourse.findUnique({
    where: { userId_language: { userId, language } },
  });
  if (!course)
    throw notFound("USER_COURSE_NOT_FOUND", "Course is not configured.");
  return course;
}
