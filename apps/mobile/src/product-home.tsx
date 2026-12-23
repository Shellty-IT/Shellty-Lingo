import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type TextInput,
} from "react-native";
import type { CourseLanguage } from "@shellty/api-contracts";
import { getCopy, type Locale } from "@shellty/i18n";

import { ChatTab } from "./home/chat-tab";
import { LearnTab } from "./home/learn-tab";
import type { CoursePathMode } from "./learning/course-path";
import { NavBar } from "./home/nav-bar";
import { ProfileTab } from "./home/profile-tab";
import { ProgressTab } from "./home/progress-tab";
import { useStyles } from "./home/styles";
import { ThaiTab } from "./home/thai-tab";
import { TodayTab } from "./home/today-tab";
import type { Tab } from "./home/types";
import { useReleaseConfig, sendTelemetry } from "./queries/release";
import { ListeningLab } from "./listening-lab";
import type { LearningIntent } from "./learning-intent";
import { CourseSwitcher } from "./ui/course-switcher";
import {
  revokeLearningPush,
  watchLearningPush,
  type LearningPushTarget,
} from "./learning-push";

export function ProductHome({
  token,
  userId,
  locale,
  language,
  displayName,
  email,
  onCourseChange,
  onSignOut,
}: {
  token: string;
  userId: string;
  locale: Locale;
  language: CourseLanguage;
  displayName: string;
  email: string;
  onCourseChange: (language: CourseLanguage) => Promise<void>;
  onSignOut: () => void;
}) {
  const styles = useStyles();
  const copy = useMemo(() => getCopy(locale), [locale]);
  const [tab, setTab] = useState<Tab>("today");
  const [pathMode, setPathMode] = useState<CoursePathMode>("map");
  const [practiceLesson, setPracticeLesson] = useState<string>();
  const [pushTarget, setPushTarget] = useState<LearningPushTarget>();
  const [actionError, setActionError] = useState<string | null>(null);
  const [courseSwitching, setCourseSwitching] = useState(false);
  const [learningIntent, setLearningIntent] = useState<LearningIntent | null>(
    null,
  );
  const [learningFocused, setLearningFocused] = useState(false);
  const [practiceFocused, setPracticeFocused] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const scrollOffset = useRef(0);
  const focusedInput = useRef<TextInput | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const releaseQuery = useReleaseConfig(token);

  // Fires once per screen mount, matching the previous one-shot telemetry call.
  const telemetrySent = useRef(false);
  useEffect(() => {
    if (telemetrySent.current) return;
    telemetrySent.current = true;
    sendTelemetry(token, "app_opened", { language, locale });
  }, [token, language, locale]);

  useEffect(() => {
    focusedInput.current = null;
    clearTimeout(focusTimer.current);
    scrollOffset.current = 0;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [learningFocused, practiceFocused, tab]);

  const listeningAvailable =
    releaseQuery.data?.flags.find((flag) => flag.key === "listening_lab")
      ?.available === true;
  const speakingAvailable =
    releaseQuery.data?.flags.find((flag) => flag.key === "async_speaking")
      ?.available === true;
  const aiAvailable =
    releaseQuery.data?.flags.find((flag) => flag.key === "ai_conversations")
      ?.available === true;

  useEffect(() => watchLearningPush(userId, setPushTarget), [userId]);
  useEffect(() => {
    if (!pushTarget || courseSwitching || learningFocused || practiceFocused)
      return;
    setPushTarget(undefined);
    setCourseSwitching(true);
    void (async () => {
      try {
        if (pushTarget.language !== language)
          await onCourseChange(pushTarget.language);
        setPracticeLesson(undefined);
        setLearningIntent(
          pushTarget.action === "reviews"
            ? { requestId: `learning-reminder:${Date.now()}`, kind: "reviews" }
            : null,
        );
        setTab(pushTarget.action === "reviews" ? "learn" : "today");
      } catch {
        setActionError(copy.courseSwitchError);
      } finally {
        setCourseSwitching(false);
      }
    })();
  }, [
    copy.courseSwitchError,
    courseSwitching,
    language,
    learningFocused,
    onCourseChange,
    practiceFocused,
    pushTarget,
  ]);

  const showTab = (next: Tab) => {
    if (next === "chat") setPracticeLesson(undefined);
    setTab(next);
  };
  const openThai = () => setTab("thai");
  const measureAnswerInput = useCallback(() => {
    const input = focusedInput.current;
    const scroll = scrollRef.current;
    if (!input || !scroll) return;
    scroll.getNativeScrollRef()?.measureInWindow((_x, top) => {
      input.measureInWindow((_inputX, inputTop) => {
        if (focusedInput.current !== input) return;
        scroll.scrollTo({
          y: Math.max(0, scrollOffset.current + inputTop - top - 16),
          animated: true,
        });
      });
    });
  }, []);
  const revealAnswerInput = useCallback(
    (input?: TextInput | null) => {
      focusedInput.current = input ?? null;
      clearTimeout(focusTimer.current);
      measureAnswerInput();
      focusTimer.current = setTimeout(measureAnswerInput, 250);
    },
    [measureAnswerInput],
  );
  const resetExerciseViewport = useCallback(() => {
    clearTimeout(focusTimer.current);
    focusedInput.current = null;
    scrollOffset.current = 0;
    Keyboard.dismiss();
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, []);
  useEffect(() => {
    const subscription = Keyboard.addListener(
      "keyboardDidShow",
      measureAnswerInput,
    );
    return () => {
      subscription.remove();
      clearTimeout(focusTimer.current);
    };
  }, [measureAnswerInput]);
  const globalTab = tab !== "thai" && tab !== "listening";
  const titleByTab: Partial<Record<Tab, string>> = {
    today: copy.today,
    learn: copy.learn,
    chat: copy.practice,
    progress: copy.progress,
  };

  const changeCourse = async (next: CourseLanguage) => {
    if (next === language || courseSwitching) return;
    setActionError(null);
    setCourseSwitching(true);
    try {
      await onCourseChange(next);
      setLearningIntent(null);
      setPracticeLesson(undefined);
      setLearningFocused(false);
      if (tab === "learn") resetExerciseViewport();
      else setTab("today");
    } catch {
      setActionError(copy.courseSwitchError);
    } finally {
      setCourseSwitching(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        onScroll={(event) => {
          scrollOffset.current = event.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
      >
        {globalTab &&
        tab !== "profile" &&
        !learningFocused &&
        !practiceFocused ? (
          <View style={styles.screenHeader}>
            <View style={styles.screenHeading}>
              <Text style={styles.screenBrand}>Shellty Lingo</Text>
              <Text accessibilityRole="header" style={styles.screenTitle}>
                {titleByTab[tab]}
              </Text>
            </View>
            <CourseSwitcher
              language={language}
              copy={copy}
              disabled={courseSwitching}
              onChange={(next) => void changeCourse(next)}
            />
          </View>
        ) : null}
        {/* Dismissible so an action failure (send, budget cap, toggle) is
            surfaced without blocking the rest of the screen. */}
        {actionError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Text style={styles.errorBannerText}>{actionError}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.dismiss}
              onPress={() => setActionError(null)}
              style={styles.errorBannerDismiss}
            >
              <Text style={styles.errorBannerClose}>×</Text>
            </Pressable>
          </View>
        ) : null}

        {tab === "today" ? (
          <TodayTab
            token={token}
            language={language}
            locale={locale}
            copy={copy}
            aiAvailable={aiAvailable}
            onOpenThai={openThai}
            onSelectTab={showTab}
            onStartLearning={(intent) => {
              setLearningIntent(intent);
              setTab("learn");
            }}
          />
        ) : null}
        {tab === "learn" ? (
          <LearnTab
            key={language}
            token={token}
            locale={locale}
            language={language}
            pathMode={pathMode}
            onPathModeChange={setPathMode}
            copy={copy}
            listeningAvailable={listeningAvailable}
            onOpenThai={openThai}
            onOpenListening={() => setTab("listening")}
            onPractice={
              aiAvailable
                ? (sessionId) => {
                    setPracticeLesson(sessionId);
                    setTab("chat");
                  }
                : undefined
            }
            initialIntent={learningIntent}
            onIntentHandled={() => setLearningIntent(null)}
            onFocusedChange={setLearningFocused}
            onAnswerFocus={revealAnswerInput}
            onExerciseChange={resetExerciseViewport}
          />
        ) : null}
        {tab === "listening" ? (
          <ListeningLab
            token={token}
            locale={locale}
            language={language}
            speakingEnabled={speakingAvailable}
            onBack={() => setTab("learn")}
          />
        ) : null}
        {tab === "thai" ? (
          <ThaiTab
            token={token}
            locale={locale}
            copy={copy}
            onBack={() => setTab("learn")}
            onActionError={() => setActionError(copy.conversationLoadErrorBody)}
          />
        ) : null}
        {tab === "chat" ? (
          <ChatTab
            key={language}
            lessonSessionId={practiceLesson}
            onOpenReviews={() => {
              setLearningIntent({
                requestId: `conversation-reviews:${Date.now()}`,
                kind: "reviews",
              });
              setTab("learn");
            }}
            token={token}
            locale={locale}
            language={language}
            copy={copy}
            scrollRef={scrollRef}
            onActionError={() => setActionError(copy.noData)}
            voiceEnabled={speakingAvailable}
            onFocusedChange={setPracticeFocused}
          />
        ) : null}
        {tab === "progress" ? (
          <ProgressTab
            token={token}
            language={language}
            locale={locale}
            copy={copy}
          />
        ) : null}
        {tab === "profile" ? (
          <ProfileTab
            token={token}
            userId={userId}
            language={language}
            locale={locale}
            copy={copy}
            displayName={displayName}
            email={email}
            onSignOut={() =>
              void revokeLearningPush(token)
                .catch(() => undefined)
                .finally(onSignOut)
            }
            onActionError={() => setActionError(copy.noData)}
          />
        ) : null}
      </ScrollView>
      {tab !== "thai" &&
      tab !== "listening" &&
      !learningFocused &&
      !practiceFocused ? (
        <NavBar
          tab={tab}
          onSelect={showTab}
          aiAvailable={aiAvailable}
          copy={copy}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}
