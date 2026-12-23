import { Pressable, Text, View } from "react-native";
import type { CourseLanguage, LearningDashboard } from "@shellty/api-contracts";
import type { TranslationMap } from "@shellty/i18n";

import { CoursePath, type CoursePathMode } from "./course-path";
import { PrimaryButton } from "./shared";
import { useStyles } from "./styles";

export function DashboardView({
  dashboard,
  language,
  copy,
  onStartPlacement,
  onOpenReviews,
  onStartLesson,
  pathMode,
  onPathModeChange,
  onChapterChange,
  onStartC1Exam,
  onOpenTheory,
  disabled,
}: {
  dashboard: LearningDashboard;
  language: CourseLanguage;
  copy: TranslationMap;
  onStartPlacement: () => void;
  onOpenReviews: () => void;
  onStartLesson: (
    courseSlug: string,
    lessonSlug: string,
    moduleSlug: string,
  ) => void;
  pathMode: CoursePathMode;
  onPathModeChange: (mode: CoursePathMode) => void;
  onChapterChange?: () => void;
  onStartC1Exam: () => void;
  onOpenTheory: () => void;
  disabled: boolean;
}) {
  const styles = useStyles();
  return (
    <>
      <View style={styles.courseHeader}>
        <View>
          <Text style={styles.eyebrow}>{copy.lessons}</Text>
          <Text style={styles.title}>
            {language === "en" ? copy.english : copy.thai}
          </Text>
        </View>
        <Text style={styles.level}>
          {copy.levelLabel} {dashboard.level}
        </Text>
      </View>
      <CoursePath
        dashboard={dashboard}
        copy={copy}
        mode={pathMode}
        onModeChange={onPathModeChange}
        onChapterChange={onChapterChange}
        onStartLesson={onStartLesson}
        disabled={disabled}
      />
      <View style={styles.darkCard}>
        <Text style={styles.darkTitle}>
          {dashboard.placementCompleted
            ? copy.retakePlacement
            : copy.placementBadge}
        </Text>
        <Text style={styles.darkBody}>{copy.placementMeta}</Text>
        <PrimaryButton
          label={
            dashboard.placementCompleted
              ? copy.retakePlacement
              : copy.startPlacement
          }
          onPress={onStartPlacement}
          disabled={disabled}
        />
      </View>
      {dashboard.c1ExamAvailable ? (
        <View style={styles.darkCard}>
          <Text style={styles.darkTitle}>{copy.c1ExamTitle}</Text>
          <Text style={styles.darkBody}>{copy.c1ExamDescription}</Text>
          <PrimaryButton
            label={copy.c1ExamStart}
            onPress={onStartC1Exam}
            disabled={disabled}
          />
        </View>
      ) : null}
      {dashboard.c1ExamPassed ? (
        <View style={styles.reviewBanner}>
          <Text style={styles.optionTitle}>{copy.c1ExamPassed}</Text>
        </View>
      ) : null}
      {dashboard.dueReviews > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${copy.reviews}: ${dashboard.dueReviews} ${copy.dueSuffix}`}
          accessibilityState={{ disabled }}
          disabled={disabled}
          style={styles.reviewBanner}
          onPress={onOpenReviews}
        >
          <View>
            <Text style={styles.optionTitle}>{copy.reviews}</Text>
            <Text style={styles.detail}>
              {dashboard.dueReviews} {copy.dueSuffix}
            </Text>
          </View>
          <Text style={styles.reviewCount}>{dashboard.dueReviews}</Text>
        </Pressable>
      ) : null}
      <View style={styles.theorySection}>
        <Text style={styles.eyebrow}>{copy.categoryTheory}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.theoryOpen}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onOpenTheory}
          style={styles.lessonCard}
        >
          <View style={styles.flex}>
            <Text style={styles.optionTitle}>{copy.theoryOpen}</Text>
            <Text style={styles.detail}>{copy.theoryDescription}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </View>
    </>
  );
}
