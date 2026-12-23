-- AlterEnum
ALTER TYPE "NotificationDeliveryStatus" ADD VALUE 'sending';

-- AlterTable
ALTER TABLE "user_courses" ADD COLUMN     "weekly_goal_days" INTEGER NOT NULL DEFAULT 5;

-- AlterTable
ALTER TABLE "notification_preferences" ADD COLUMN     "weekdays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5, 6, 7]::INTEGER[];

-- AlterTable
ALTER TABLE "notification_deliveries" ADD COLUMN     "provider_ticket" VARCHAR(100),
ADD COLUMN     "push_token" VARCHAR(150);

-- CreateTable
CREATE TABLE "daily_activities" (
    "user_course_id" UUID NOT NULL,
    "local_date" VARCHAR(10) NOT NULL,
    "timezone" VARCHAR(100) NOT NULL,
    "qualified_at" TIMESTAMP(3),
    "review_completed_at" TIMESTAMP(3),
    "lesson_count" INTEGER NOT NULL DEFAULT 0,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "conversation_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "daily_activities_pkey" PRIMARY KEY ("user_course_id","local_date")
);

-- CreateTable
CREATE TABLE "reward_ledger" (
    "user_course_id" UUID NOT NULL,
    "source_key" VARCHAR(120) NOT NULL,
    "activity_id" UUID NOT NULL,
    "xp" INTEGER NOT NULL,
    "rule_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reward_ledger_pkey" PRIMARY KEY ("user_course_id","source_key")
);

-- CreateTable
CREATE TABLE "achievement_grants" (
    "user_course_id" UUID NOT NULL,
    "badge" VARCHAR(40) NOT NULL,
    "earned_at" TIMESTAMP(3) NOT NULL,
    "rule_version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "achievement_grants_pkey" PRIMARY KEY ("user_course_id","badge")
);

-- CreateTable
CREATE TABLE "push_devices" (
    "user_id" UUID NOT NULL,
    "token" VARCHAR(150) NOT NULL,

    CONSTRAINT "push_devices_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "reward_ledger_user_course_id_activity_id_idx" ON "reward_ledger"("user_course_id", "activity_id");

-- CreateIndex
CREATE UNIQUE INDEX "push_devices_token_key" ON "push_devices"("token");

-- AddForeignKey
ALTER TABLE "daily_activities" ADD CONSTRAINT "daily_activities_user_course_id_fkey" FOREIGN KEY ("user_course_id") REFERENCES "user_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_user_course_id_fkey" FOREIGN KEY ("user_course_id") REFERENCES "user_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievement_grants" ADD CONSTRAINT "achievement_grants_user_course_id_fkey" FOREIGN KEY ("user_course_id") REFERENCES "user_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_courses ADD CONSTRAINT user_courses_weekly_goal_days_check
    CHECK (weekly_goal_days IN (3, 5, 7));

WITH completions AS (
    SELECT user_course_id, created_at AS completed_at FROM learning_events
    WHERE name IN ('lesson_completed', 'review_completed', 'conversation_completed')
    UNION ALL
    SELECT user_course_id, completed_at FROM learning_sessions WHERE kind = 'lesson' AND status = 'completed'
    UNION ALL
    SELECT item.user_course_id, attempt.reviewed_at
    FROM review_attempts attempt JOIN review_items item ON item.id = attempt.review_item_id
    UNION ALL
    SELECT user_course_id, completed_at FROM ai_conversations WHERE status = 'completed'
), dated AS (
    SELECT course.id AS user_course_id, completion.completed_at,
           COALESCE(zone.name, 'UTC') AS timezone,
           (completion.completed_at AT TIME ZONE 'UTC' AT TIME ZONE COALESCE(zone.name, 'UTC'))::date AS local_date
    FROM completions completion JOIN user_courses course ON course.id = completion.user_course_id
    LEFT JOIN pg_timezone_names zone ON zone.name = course.timezone
    WHERE completion.completed_at IS NOT NULL
)
INSERT INTO daily_activities (user_course_id, local_date, timezone, qualified_at)
SELECT user_course_id, local_date::text, timezone, MIN(completed_at)
FROM dated GROUP BY user_course_id, local_date, timezone;

WITH evidence AS (
    SELECT user_course_id, 'first-lesson' AS badge, completed_at AS earned_at
    FROM lesson_progress WHERE completed_at IS NOT NULL
    UNION ALL
    SELECT user_course_id, 'first-lesson', completed_at
    FROM learning_sessions WHERE kind = 'lesson' AND status = 'completed' AND completed_at IS NOT NULL
    UNION ALL
    SELECT user_course_id, 'first-conversation', completed_at
    FROM ai_conversations WHERE status = 'completed' AND completed_at IS NOT NULL
    UNION ALL
    SELECT user_course_id, CASE name WHEN 'lesson_completed' THEN 'first-lesson' ELSE 'first-conversation' END, created_at
    FROM learning_events WHERE name IN ('lesson_completed', 'conversation_completed') AND user_course_id IS NOT NULL
    UNION ALL
    SELECT user_course_id, 'five-days', qualified_at FROM (
        SELECT user_course_id, qualified_at, row_number() OVER (PARTITION BY user_course_id ORDER BY local_date) AS day_number
        FROM daily_activities
    ) historical_days WHERE day_number = 5
    UNION ALL
    SELECT user_course_id, 'twenty-phrases', CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
    FROM review_items WHERE vocabulary_id IS NOT NULL AND repetitions >= 2 AND interval_minutes >= 1440
    GROUP BY user_course_id HAVING count(*) >= 20
)
INSERT INTO achievement_grants (user_course_id, badge, earned_at)
SELECT user_course_id, badge, MIN(earned_at) FROM evidence GROUP BY user_course_id, badge;
