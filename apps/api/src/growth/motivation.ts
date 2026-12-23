import type { Prisma } from "../generated/prisma/client";
import { localDateKey } from "./growth-engine";

type Transaction = Prisma.TransactionClient;
type ActivityCourse = { id: string; timezone: string; currentLevel: string };
type Completion =
  | { kind: "lesson"; id: string; lessonId: string; first: boolean }
  | { kind: "review"; id: string; vocabulary: boolean }
  | { kind: "conversation"; id: string; learnerTurns: number };

export async function lockActivityCourse(
  transaction: Transaction,
  userCourseId: string,
): Promise<ActivityCourse> {
  const [course] = await transaction.$queryRaw<ActivityCourse[]>`
    SELECT id, timezone, current_level AS "currentLevel"
    FROM user_courses WHERE id = ${userCourseId}::uuid FOR NO KEY UPDATE
  `;
  if (!course) throw new Error("Activity course no longer exists.");
  return course;
}

export const consolidatedPhraseFilter = (userCourseId: string) => ({
  userCourseId,
  vocabularyId: { not: null },
  repetitions: { gte: 2 },
  intervalMinutes: { gte: 1440 },
});

export async function recordMotivation(
  transaction: Transaction,
  course: ActivityCourse,
  activity: Completion,
  now: Date,
): Promise<number> {
  const localDate = localDateKey(now, course.timezone);
  const userCourseId = course.id;
  const badgeGrants = [];
  let reward: { sourceKey: string; xp: number } | undefined;

  if (activity.kind === "lesson") {
    badgeGrants.push("first-lesson");
    reward = activity.first
      ? { sourceKey: `lesson:${activity.lessonId}:first`, xp: 20 }
      : { sourceKey: `lesson:${activity.lessonId}:${localDate}`, xp: 5 };
  }
  if (activity.kind === "conversation") {
    badgeGrants.push("first-conversation");
    if (activity.learnerTurns >= 3)
      reward = { sourceKey: `conversation:${activity.id}`, xp: 20 };
  }

  if (activity.kind !== "conversation" || activity.learnerTurns >= 3) {
    const counter =
      activity.kind === "lesson"
        ? "lessonCount"
        : activity.kind === "review"
          ? "reviewCount"
          : "conversationCount";
    const key = { userCourseId, localDate };
    const day = await transaction.dailyActivity.upsert({
      where: { userCourseId_localDate: key },
      create: { ...key, timezone: course.timezone, [counter]: 1 },
      update: { [counter]: { increment: 1 } },
    });
    if (activity.kind === "review" && day.reviewCount % 5 === 0)
      reward = {
        sourceKey: `reviews:${localDate}:${day.reviewCount / 5}`,
        xp: 10,
      };
    const reviewCompleted =
      activity.kind === "review" &&
      !day.reviewCompletedAt &&
      (day.reviewCount >= 5 ||
        (await transaction.reviewItem.count({
          where: {
            userCourseId,
            level:
              course.currentLevel as Prisma.ReviewItemUncheckedCreateInput["level"],
            dueAt: { lte: now },
          },
        })) === 0);
    const qualifies =
      !day.qualifiedAt && (activity.kind !== "review" || reviewCompleted);
    if (qualifies || reviewCompleted) {
      await transaction.dailyActivity.update({
        where: { userCourseId_localDate: key },
        data: {
          ...(qualifies ? { qualifiedAt: now } : {}),
          ...(reviewCompleted ? { reviewCompletedAt: now } : {}),
        },
      });
      if (qualifies) {
        const activeDays = await transaction.dailyActivity.count({
          where: { userCourseId, qualifiedAt: { not: null } },
        });
        if (activeDays === 5) badgeGrants.push("five-days");
      }
    }
  }

  if (
    activity.kind === "review" &&
    activity.vocabulary &&
    (await transaction.reviewItem.count({
      where: consolidatedPhraseFilter(userCourseId),
    })) >= 20
  )
    badgeGrants.push("twenty-phrases");

  if (badgeGrants.length > 0)
    await transaction.achievementGrant.createMany({
      data: badgeGrants.map((badge) => ({
        userCourseId,
        badge,
        earnedAt: now,
      })),
      skipDuplicates: true,
    });

  if (!reward) return 0;
  const inserted = await transaction.rewardLedger.createMany({
    data: { userCourseId, activityId: activity.id, ...reward, createdAt: now },
    skipDuplicates: true,
  });
  return inserted.count ? reward.xp : 0;
}
