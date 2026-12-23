import { useEffect, useRef } from "react";
import { Pressable, Text, View } from "react-native";
import type {
  CourseLanguage,
  InterfaceLocale,
  TodayPlanItemKind,
} from "@shellty/api-contracts";
import type { TranslationMap } from "@shellty/i18n";

import type { LearningIntent } from "../learning-intent";
import { useTodayPlan } from "../queries/growth";
import { sendTelemetry } from "../queries/release";
import { StatePanel } from "../ui/state-panel";
import { PrimaryButton } from "../ui/primary-button";
import { CircuitBackdrop } from "../ui/circuit-backdrop";
import { MajaPortrait } from "../ui/learning-illustrations";
import { ShelltyIcon, type ShelltyIconName } from "../ui/shellty-icon";
import type { Tab } from "./types";
import { useStyles } from "./styles";

const activityIcons = {
  lesson: "learn",
  review: "review",
  conversation: "practice",
  thai: "thai",
} as const satisfies Record<TodayPlanItemKind, ShelltyIconName>;

export function TodayTab({
  token,
  language,
  locale,
  copy,
  aiAvailable,
  onOpenThai,
  onSelectTab,
  onStartLearning,
}: {
  token: string;
  language: CourseLanguage;
  locale: InterfaceLocale;
  copy: TranslationMap;
  aiAvailable: boolean;
  onOpenThai: () => void;
  onSelectTab: (tab: Tab) => void;
  onStartLearning: (intent: LearningIntent) => void;
}) {
  const styles = useStyles();
  const planQuery = useTodayPlan(token, language, locale);
  const plan = planQuery.data;
  const trackedPlan = useRef<string | null>(null);

  useEffect(() => {
    if (!plan) return;
    const fingerprint = `${plan.language}:${plan.items.map((item) => item.id).join(",")}`;
    if (trackedPlan.current === fingerprint) return;
    trackedPlan.current = fingerprint;
    sendTelemetry(token, "today_plan_viewed", {
      language,
      itemCount: plan.items.length,
      completedItems: plan.completedItems,
      completedMinutes: plan.completedMinutes,
      dailyMinutes: plan.dailyMinutes,
      totalMinutes: plan.totalMinutes,
    });
  }, [language, plan, token]);

  if (planQuery.isLoading && !plan)
    return (
      <StatePanel
        kind="loading"
        title={copy.planLoading}
        body={copy.planLoadingBody}
      />
    );
  if (planQuery.isError && !plan)
    return (
      <StatePanel
        kind="error"
        title={copy.planErrorTitle}
        body={copy.planErrorBody}
        actionLabel={copy.retry}
        onAction={() => void planQuery.refetch()}
      />
    );

  const items = plan?.items ?? [];
  const remainingItems = items.filter((item) => !item.completed);
  const recommended = remainingItems[0];
  const nextItems = remainingItems.slice(1);
  const completed = plan?.completedItems ?? 0;
  const completedMinutes = plan?.completedMinutes ?? 0;
  const dailyMinutes = plan?.dailyMinutes ?? 1;
  const progressPercent = Math.round(
    (Math.min(completedMinutes, dailyMinutes) / Math.max(1, dailyMinutes)) *
      100,
  );
  const taskLabels = {
    lesson: copy.taskLesson,
    review: copy.taskReviews,
    conversation: copy.taskConversation,
  };

  const selectItem = (item: (typeof items)[number], position: number) => {
    sendTelemetry(token, "today_plan_item_selected", {
      language,
      kind: item.kind,
      position,
      minutes: item.minutes,
    });
    if (item.action === "thai") {
      onOpenThai();
      return;
    }
    if (item.action === "conversation") {
      onSelectTab(aiAvailable ? "chat" : "learn");
      return;
    }
    const requestId = `${item.id}:${Date.now()}`;
    if (item.action === "reviews") {
      onStartLearning({ requestId, kind: "reviews" });
      return;
    }
    if (item.action.startsWith("lesson:")) {
      onStartLearning({
        requestId,
        kind: "lesson",
        lessonSlug: item.action.slice("lesson:".length),
        target: item.lessonTarget,
      });
      return;
    }
    onStartLearning({ requestId, kind: "browse" });
  };

  return (
    <View style={styles.section}>
      {recommended ? (
        <View style={styles.recommendedCard}>
          <CircuitBackdrop />
          <View style={styles.recommendedHeader}>
            <View style={styles.recommendedLead}>
              <Text style={styles.recommendedEyebrow}>
                {copy.recommendedNow}
              </Text>
              <Text accessibilityRole="header" style={styles.recommendedTitle}>
                {recommended.title}
              </Text>
            </View>
            <MajaPortrait scene="welcome" width={90} />
          </View>
          <Text style={styles.recommendedText}>{recommended.detail}</Text>
          <View style={styles.recommendedTime}>
            <ShelltyIcon name="clock" size={23} onDark />
            <Text style={styles.recommendedMeta}>
              {recommended.minutes} {copy.minutesShort}
            </Text>
          </View>
          <PrimaryButton
            brand
            label={copy.startSession}
            accessibilityLabel={`${copy.startSession}: ${recommended.title}, ${recommended.minutes} ${copy.minutesShort}`}
            onPress={() => selectItem(recommended, 1)}
          />
        </View>
      ) : (
        <StatePanel
          kind={items.length ? "success" : "empty"}
          title={items.length ? copy.todayCompleteTitle : copy.todayEmptyTitle}
          body={items.length ? copy.todayCompleteBody : copy.todayEmptyBody}
          actionLabel={copy.learn}
          onAction={() =>
            onStartLearning({
              requestId: `extra:${Date.now()}`,
              kind: "browse",
            })
          }
        />
      )}
      <View style={styles.todayOverview}>
        <View style={styles.todayOverviewRow}>
          <View style={styles.grow}>
            <Text style={styles.todayOverviewTitle}>{copy.plan}</Text>
            <Text style={styles.todayOverviewMeta}>
              {completedMinutes}/{dailyMinutes} {copy.minutesShort} ·{" "}
              {completed} {copy.completedSuffix}
            </Text>
          </View>
          <View style={styles.todayProgressBadge}>
            <Text style={styles.todayProgressValue}>{progressPercent}%</Text>
          </View>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={copy.plan}
          aria-valuemin={0}
          aria-valuemax={Math.max(1, dailyMinutes)}
          aria-valuenow={Math.min(completedMinutes, dailyMinutes)}
          accessibilityValue={{
            min: 0,
            max: Math.max(1, dailyMinutes),
            now: Math.min(completedMinutes, dailyMinutes),
          }}
          style={styles.todayProgressTrack}
        >
          <View
            style={[
              styles.todayProgressFill,
              {
                width: `${progressPercent}%`,
              },
            ]}
          />
        </View>
      </View>
      {plan?.dailyTasks?.length ? (
        <View style={styles.info}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {copy.dailyTasks}
          </Text>
          {plan.dailyTasks.map((task) => (
            <Text
              key={task.kind}
              accessibilityLabel={`${taskLabels[task.kind]}. ${task.completed ? copy.completed : copy.nextLesson}`}
              style={styles.cardDetail}
            >
              {task.completed ? "✓" : "○"} {taskLabels[task.kind]}
            </Text>
          ))}
        </View>
      ) : null}
      {nextItems.length > 0 ? (
        <>
          <Text style={styles.sectionLabel}>{copy.nextUp}</Text>
          {nextItems.map((item, index) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}. ${item.detail}. ${item.minutes} ${copy.minutesShort}`}
              style={styles.planCard}
              onPress={() => selectItem(item, index + 2)}
            >
              <View style={styles.planIcon} accessible={false}>
                <ShelltyIcon name={activityIcons[item.kind]} size={38} active />
              </View>
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardDetail}>{item.detail}</Text>
              </View>
              <Text style={styles.minutes}>
                {item.minutes} {copy.minutesShort} ›
              </Text>
            </Pressable>
          ))}
        </>
      ) : null}
    </View>
  );
}
