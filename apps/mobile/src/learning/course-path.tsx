import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  findNextCourseLesson,
  type CourseCategory,
  type LearningDashboard,
} from "@shellty/api-contracts";
import type { TranslationMap } from "@shellty/i18n";
import { radii, spacing, typography } from "@shellty/ui";

import { CircuitBackdrop } from "../ui/circuit-backdrop";
import { ShelltyIcon } from "../ui/shellty-icon";
import { createThemedStyles } from "../ui/theme";

export type CoursePathMode = "map" | "list";

const categoryLabels = {
  general: "categoryGeneral",
  vocabulary: "categoryVocabulary",
  grammar: "categoryGrammar",
  phrases: "categoryPhrases",
  business: "categoryBusiness",
  it: "categoryIt",
} as const satisfies Record<CourseCategory, keyof TranslationMap>;

const chapterKey = (courseSlug: string, moduleSlug: string) =>
  `${courseSlug}:${moduleSlug}`;

export function CoursePath({
  dashboard,
  copy,
  mode,
  onModeChange,
  onChapterChange,
  onStartLesson,
  disabled,
}: {
  dashboard: LearningDashboard;
  copy: TranslationMap;
  mode: CoursePathMode;
  onModeChange: (mode: CoursePathMode) => void;
  onChapterChange?: () => void;
  onStartLesson: (
    courseSlug: string,
    lessonSlug: string,
    moduleSlug: string,
  ) => void;
  disabled: boolean;
}) {
  const styles = useStyles();
  const [selectedChapter, setSelectedChapter] = useState<string>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [category, setCategory] = useState<CourseCategory>();
  const chapters = dashboard.courses.flatMap((course) =>
    course.modules
      .filter((module) => module.lessons.length > 0)
      .map((module) => ({
        course,
        module,
        key: chapterKey(course.slug, module.slug),
        completed: module.lessons.filter(
          (lesson) => lesson.status === "completed",
        ).length,
      })),
  );
  const next = findNextCourseLesson(
    dashboard.courses,
    (lesson) => lesson.status,
  );
  const currentChapter =
    next && chapterKey(next.target.courseSlug, next.target.moduleSlug);
  const selection = chapters.findIndex(
    (chapter) => chapter.key === (selectedChapter ?? currentChapter),
  );
  const index = selection < 0 ? 0 : selection;
  const chapter = chapters[index];
  if (!chapter) return <Text style={styles.empty}>{copy.coursePathEmpty}</Text>;

  const categories = [...new Set(chapters.map((item) => item.course.category))];
  const chooseChapter = (key?: string) => {
    setSelectedChapter(key);
    setPickerOpen(false);
    onChapterChange?.();
  };
  const progress = `${chapter.completed}/${chapter.module.lessons.length}`;
  const currentPosition =
    chapter.key === currentChapter && next
      ? chapter.module.lessons.indexOf(next.lesson)
      : -1;

  return (
    <View style={styles.path}>
      <View style={styles.toolbar}>
        <View style={styles.segment}>
          {(["map", "list"] as const).map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === option }}
              aria-pressed={mode === option}
              onPress={() => onModeChange(option)}
              style={[
                styles.control,
                mode === option && styles.controlSelected,
              ]}
            >
              <Text
                style={[
                  styles.controlText,
                  mode === option && styles.selectedText,
                ]}
              >
                {option === "map" ? copy.coursePathMap : copy.coursePathList}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: pickerOpen }}
          onPress={() => setPickerOpen((open) => !open)}
          style={styles.control}
        >
          <Text style={styles.selectedText}>{copy.courseChapters}</Text>
          <Text
            importantForAccessibility="no"
            aria-hidden
            style={styles.selectedText}
          >
            {pickerOpen ? "⌃" : "⌄"}
          </Text>
        </Pressable>
      </View>

      {pickerOpen ? (
        <View style={styles.picker}>
          {categories.length > 1 ? (
            <View style={styles.filters}>
              {[undefined, ...categories].map((option) => (
                <Pressable
                  key={option ?? "all"}
                  accessibilityRole="button"
                  accessibilityState={{ selected: category === option }}
                  aria-pressed={category === option}
                  onPress={() => setCategory(option)}
                  style={[
                    styles.control,
                    category === option && styles.controlSelected,
                  ]}
                >
                  <Text style={styles.controlText}>
                    {option ? copy[categoryLabels[option]] : copy.allChapters}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {chapters.map((item, itemIndex) =>
            !category || item.course.category === category ? (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: chapter.key === item.key }}
                aria-pressed={chapter.key === item.key}
                onPress={() => chooseChapter(item.key)}
                style={[
                  styles.choice,
                  chapter.key === item.key && styles.controlSelected,
                ]}
              >
                <View style={styles.grow}>
                  <Text style={styles.lessonTitle}>
                    {itemIndex + 1}. {item.module.title}
                  </Text>
                  <Text style={styles.detail}>{item.course.title}</Text>
                </View>
                <Text style={styles.controlText}>
                  {item.completed}/{item.module.lessons.length}
                </Text>
              </Pressable>
            ) : null,
          )}
        </View>
      ) : null}

      <View style={styles.chapter}>
        <CircuitBackdrop />
        <View style={styles.chapterContent}>
          <Text style={styles.chapterIndex}>
            {copy.courseChapter} {index + 1}/{chapters.length} ·{" "}
            {copy[categoryLabels[chapter.course.category]]}
          </Text>
          <Text accessibilityRole="header" style={styles.chapterTitle}>
            {chapter.module.title}
          </Text>
          <Text style={styles.chapterDetail}>
            {chapter.course.title} · {chapter.course.level}
          </Text>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={copy.chapterProgress}
            accessibilityValue={{
              min: 0,
              now: chapter.completed,
              max: chapter.module.lessons.length,
            }}
            style={styles.progress}
          >
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${(chapter.completed / chapter.module.lessons.length) * 100}%`,
                  },
                ]}
              />
            </View>
            <Text style={styles.chapterDetail}>{progress}</Text>
          </View>
        </View>
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          aria-hidden
        >
          <ShelltyIcon name="learn" size={52} onDark />
        </View>
      </View>

      {!next ? (
        <Text style={styles.empty}>{copy.coursePathComplete}</Text>
      ) : null}
      {currentChapter && chapter.key !== currentChapter ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => chooseChapter()}
          style={styles.control}
        >
          <Text style={styles.selectedText}>{copy.backToCurrentLesson}</Text>
        </Pressable>
      ) : null}
      {next && currentPosition > 1 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${next.lesson.status === "in_progress" ? copy.continueLesson : copy.start}. ${next.lesson.title}`}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() =>
            onStartLesson(
              next.target.courseSlug,
              next.target.lessonSlug,
              next.target.moduleSlug,
            )
          }
          style={[styles.control, styles.resume]}
        >
          <View style={styles.grow}>
            <Text style={styles.currentLabel}>{copy.currentLesson}</Text>
            <Text style={styles.lessonTitle}>{next.lesson.title}</Text>
          </View>
          <ShelltyIcon name="target" size={34} active />
        </Pressable>
      ) : null}

      <View style={styles.lessons}>
        {mode === "map" && chapter.module.lessons.length > 1 ? (
          <View pointerEvents="none" aria-hidden style={styles.rail} />
        ) : null}
        {chapter.module.lessons.map((lesson, position) => {
          const current = position === currentPosition;
          const completed = lesson.status === "completed";
          const underway = lesson.status === "in_progress";
          const status = completed
            ? `${copy.completed} · ${Math.round(lesson.bestScore * 100)}%`
            : `${underway ? copy.continueLesson : current ? copy.start : copy.nextLesson} · ${lesson.estimatedMinutes} ${copy.minutesShort}`;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${current ? `${copy.currentLesson}. ` : ""}${lesson.title}. ${status}`}
              accessibilityState={{ disabled }}
              disabled={disabled}
              key={lesson.slug}
              onPress={() =>
                onStartLesson(
                  chapter.course.slug,
                  lesson.slug,
                  chapter.module.slug,
                )
              }
              style={[
                styles.lesson,
                mode === "list" && styles.listRow,
                current && mode === "list" && styles.currentRow,
              ]}
            >
              <View
                style={[
                  styles.node,
                  mode === "list" && styles.listNode,
                  completed && styles.completedNode,
                  current &&
                    (mode === "map"
                      ? styles.currentNode
                      : styles.currentListNode),
                ]}
              >
                <Text
                  style={[
                    styles.nodeText,
                    completed && styles.completedText,
                    current && styles.currentNodeText,
                  ]}
                >
                  {completed ? "✓" : current ? "▶" : position + 1}
                </Text>
              </View>
              <View
                style={[
                  styles.lessonBody,
                  mode === "map" && styles.mapBody,
                  mode === "map" && position % 2 === 1 && styles.offsetBody,
                  current && mode === "map" && styles.currentRow,
                ]}
              >
                {current ? (
                  <Text style={styles.currentLabel}>{copy.currentLesson}</Text>
                ) : null}
                <Text style={styles.lessonTitle}>{lesson.title}</Text>
                <Text style={styles.detail}>{status}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {chapters.length > 1 ? (
        <View style={styles.chapterNav}>
          {[
            {
              item: chapters[index - 1],
              label: copy.previousChapter,
              glyph: "‹",
            },
            { item: chapters[index + 1], label: copy.nextChapter, glyph: "›" },
          ].map(({ item, label, glyph }) =>
            item ? (
              <Pressable
                key={label}
                accessibilityRole="button"
                onPress={() => chooseChapter(item.key)}
                style={[styles.control, styles.navigationButton]}
              >
                <Text style={styles.selectedText}>
                  {label} {glyph}
                </Text>
              </Pressable>
            ) : null,
          )}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  path: { gap: spacing[3] },
  toolbar: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  segment: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 3,
    borderRadius: radii.lg,
    backgroundColor: colors.backgroundCard,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  control: {
    minHeight: 44,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radii.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[2],
  },
  controlSelected: { backgroundColor: colors.surfaceBlueRaised },
  controlText: {
    ...typography.title,
    fontSize: 13,
    color: colors.textSecondary,
  },
  selectedText: { ...typography.title, fontSize: 13, color: colors.textAction },
  picker: {
    gap: spacing[2],
    padding: spacing[2],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.backgroundCard,
  },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: spacing[1] },
  choice: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radii.md,
  },
  grow: { flex: 1 },
  chapter: {
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing[2],
    padding: spacing[4],
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.brandPanelBorder,
    backgroundColor: colors.brandPanel,
  },
  chapterContent: { flex: 1, gap: spacing[1] },
  chapterIndex: { ...typography.title, fontSize: 12, color: colors.brandCyan },
  chapterTitle: { ...typography.heading, color: colors.brandPanelText },
  chapterDetail: {
    ...typography.body,
    fontSize: 13,
    color: colors.brandPanelMuted,
  },
  progress: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    marginTop: spacing[1],
  },
  track: {
    flex: 1,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.progressTrackInverse,
  },
  fill: {
    height: "100%",
    borderRadius: radii.pill,
    backgroundColor: colors.brandCyan,
  },
  lessons: { position: "relative", gap: spacing[2] },
  rail: {
    position: "absolute",
    left: 24,
    top: 35,
    bottom: 35,
    width: 2,
    backgroundColor: colors.borderBlue,
  },
  lesson: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    minHeight: 68,
  },
  node: {
    width: 50,
    height: 50,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderBottomWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceBlueRaised,
    borderColor: colors.borderBlue,
  },
  listNode: { width: 36, height: 36, borderBottomWidth: 1 },
  nodeText: { ...typography.title, color: colors.textAction, fontSize: 14 },
  completedNode: {
    backgroundColor: colors.surfaceTeal,
    borderColor: colors.success,
  },
  completedText: { color: colors.success },
  currentNode: {
    width: 54,
    height: 54,
    marginHorizontal: -2,
    borderWidth: 2,
    borderBottomWidth: 4,
    backgroundColor: colors.actionPrimary,
    borderColor: colors.actionPrimaryEdge,
  },
  currentListNode: {
    backgroundColor: colors.actionPrimary,
    borderColor: colors.actionPrimaryEdge,
  },
  currentNodeText: { color: colors.textOnPrimary },
  lessonBody: { flex: 1, paddingVertical: spacing[2] },
  mapBody: {
    minHeight: 68,
    justifyContent: "center",
    paddingHorizontal: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    backgroundColor: colors.backgroundCard,
    borderColor: colors.borderDefault,
  },
  offsetBody: { marginLeft: spacing[3] },
  listRow: {
    paddingHorizontal: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    backgroundColor: colors.backgroundCard,
    borderColor: colors.borderDefault,
  },
  currentRow: {
    borderColor: colors.actionPrimary,
    backgroundColor: colors.surfaceBlue,
  },
  resume: {
    borderWidth: 1,
    borderColor: colors.actionPrimary,
    backgroundColor: colors.surfaceBlue,
  },
  currentLabel: { ...typography.title, color: colors.textAction, fontSize: 12 },
  lessonTitle: { ...typography.title, fontSize: 15, color: colors.textPrimary },
  detail: { ...typography.body, fontSize: 12, color: colors.textSecondary },
  empty: { ...typography.body, color: colors.textSecondary },
  chapterNav: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  navigationButton: { flexGrow: 1, backgroundColor: colors.surfaceBlue },
}));
