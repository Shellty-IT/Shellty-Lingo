import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { CourseLanguage, InterfaceLocale } from "@shellty/api-contracts";
import type { TranslationMap } from "@shellty/i18n";

import { useProgress, useUpdateWeeklyGoal } from "../queries/growth";
import { Metric } from "./shared";
import { useStyles } from "./styles";
import { useTheme } from "../ui/theme";
import { ShelltyIcon } from "../ui/shellty-icon";

export function ProgressTab({
  token,
  language,
  locale,
  copy,
}: {
  token: string;
  language: CourseLanguage;
  locale: InterfaceLocale;
  copy: TranslationMap;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const progressQuery = useProgress(token, language, locale);
  const progress = progressQuery.data;
  const goal = useUpdateWeeklyGoal(token);
  const motivation = progress?.motivation;

  if (progressQuery.isLoading)
    return <ActivityIndicator color={colors.actionPrimary} />;
  if (progressQuery.isError && !progress)
    return <Text style={styles.error}>{copy.noData}</Text>;

  return (
    <View style={styles.section}>
      {motivation ? (
        <View style={styles.todayOverview}>
          <Text style={styles.todayOverviewMeta}>
            {language.toUpperCase()} · {progress?.level}
          </Text>
          <Text accessibilityRole="header" style={styles.todayOverviewTitle}>
            {copy.weeklyDaysGoal}
          </Text>
          <Text style={styles.metricValue}>
            {motivation.weeklyActiveDays}/{motivation.weeklyGoalDays}
          </Text>
          <Text style={styles.cardDetail}>{copy.activeDaysLabel}</Text>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={copy.weeklyDaysGoal}
            accessibilityValue={{
              min: 0,
              max: motivation.weeklyGoalDays,
              now: Math.min(
                motivation.weeklyActiveDays,
                motivation.weeklyGoalDays,
              ),
            }}
            style={styles.todayProgressTrack}
          >
            <View
              style={[
                styles.todayProgressFill,
                {
                  width: `${Math.min(100, (motivation.weeklyActiveDays / motivation.weeklyGoalDays) * 100)}%`,
                },
              ]}
            />
          </View>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={copy.weeklyDaysGoal}
            style={styles.themeOptions}
          >
            {[3, 5, 7].map((days) => (
              <Pressable
                key={days}
                accessibilityRole="radio"
                aria-checked={motivation.weeklyGoalDays === days}
                accessibilityLabel={`${days} ${copy.activeDaysLabel}`}
                disabled={goal.isPending}
                onPress={() => goal.mutate({ language, days })}
                style={[
                  styles.themeOption,
                  styles.weeklyGoalOption,
                  motivation.weeklyGoalDays === days &&
                    styles.themeOptionActive,
                ]}
              >
                <Text style={styles.themeLabel}>{days}</Text>
              </Pressable>
            ))}
          </View>
          {goal.isError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {copy.goalSaveFailed}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={styles.levelCard}>
          <Text style={styles.levelLabel}>
            {language.toUpperCase()} · {progress?.level}
          </Text>
          <Text style={styles.levelNumber}>
            {progress?.metrics.weeklyMinutes ?? 0}/
            {progress?.metrics.weeklyGoalMinutes ?? 0}
          </Text>
          <Text style={styles.cardDetail}>
            {copy.metrics} · {copy.minutesShort}
          </Text>
        </View>
      )}
      <View style={styles.metricGrid}>
        <Metric
          value={progress?.metrics.streakDays ?? 0}
          label={copy.streakDays}
          icon="streak"
        />
        <Metric
          value={progress?.metrics.accuracyPercent ?? 0}
          label={copy.accuracy}
          icon="target"
        />
        <Metric
          value={progress?.metrics.lessonsCompleted ?? 0}
          label={copy.lessonsMetric}
          icon="award"
        />
        <Metric
          value={progress?.metrics.wordsLearned ?? 0}
          label={copy.wordsMetric}
          icon="learn"
        />
      </View>
      <Text style={styles.sectionLabel}>{copy.sevenDays}</Text>
      <View style={styles.chart}>
        {progress?.lastSevenDays.map((day) => (
          <View key={day.date} style={styles.barColumn}>
            <View
              style={[
                styles.bar,
                { height: Math.max(5, Math.min(80, day.minutes * 4)) },
              ]}
            />
            <Text style={styles.barLabel}>{day.date.slice(8)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.info}>
        <Text style={styles.cardTitle}>{copy.explanation}</Text>
        <Text style={styles.cardDetail}>{progress?.explanation}</Text>
      </View>
      {motivation ? (
        <Metric value={motivation.xp} label="XP" icon="award" />
      ) : null}
      <Text style={styles.sectionLabel}>{copy.badges}</Text>
      {progress?.badges.map((badge) => (
        <View key={badge.id} style={styles.badge}>
          <ShelltyIcon name="award" active={badge.earned} />
          <View style={styles.grow}>
            <Text style={styles.cardTitle}>{badge.title}</Text>
            {badge.condition ? (
              <Text style={styles.cardDetail}>{badge.condition}</Text>
            ) : null}
            <Text style={styles.cardDetail}>
              {badge.earned ? copy.badgeEarned : copy.badgeLocked}
              {badge.earnedAt
                ? ` · ${new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(badge.earnedAt))}`
                : ""}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}
