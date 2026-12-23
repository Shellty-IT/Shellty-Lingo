import { useCallback, useState } from "react";
import { Pressable, Text, View, type TextInput } from "react-native";
import type { CourseLanguage } from "@shellty/api-contracts";
import type { Locale, TranslationMap } from "@shellty/i18n";

import type { LearningIntent } from "../learning-intent";
import { LearningFlow } from "../learning-flow";
import type { CoursePathMode } from "../learning/course-path";
import { useStyles } from "./styles";
import { ExercisePet } from "../ui/learning-illustrations";

export function LearnTab({
  token,
  locale,
  language,
  pathMode,
  onPathModeChange,
  copy,
  listeningAvailable,
  onOpenThai,
  onOpenListening,
  initialIntent,
  onIntentHandled,
  onFocusedChange,
  onAnswerFocus,
  onExerciseChange,
  onPractice,
}: {
  token: string;
  locale: Locale;
  language: CourseLanguage;
  pathMode: CoursePathMode;
  onPathModeChange: (mode: CoursePathMode) => void;
  copy: TranslationMap;
  listeningAvailable: boolean;
  onOpenThai: () => void;
  onOpenListening: () => void;
  initialIntent: LearningIntent | null;
  onIntentHandled: () => void;
  onFocusedChange: (focused: boolean) => void;
  onAnswerFocus: (input?: TextInput | null) => void;
  onExerciseChange?: () => void;
  onPractice?: (sessionId: string) => void;
}) {
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const handleFocusedChange = useCallback(
    (next: boolean) => {
      setFocused(next);
      onFocusedChange(next);
    },
    [onFocusedChange],
  );

  return (
    <View style={styles.section}>
      {!focused && language === "th" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.thaiScript}
          style={styles.thaiBanner}
          onPress={onOpenThai}
        >
          <Text style={styles.thaiGlyph}>ก</Text>
          <View style={styles.grow}>
            <Text style={styles.cardTitle}>{copy.thaiScript}</Text>
            <Text style={styles.cardDetail}>{copy.thaiScriptDetail}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ) : null}
      {!focused && listeningAvailable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.listening}
          style={styles.listeningBanner}
          onPress={onOpenListening}
        >
          <ExercisePet name="Echo" size={54} />
          <View style={styles.grow}>
            <Text style={styles.cardTitle}>{copy.listening}</Text>
            <Text style={styles.cardDetail}>{copy.listeningBody}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ) : null}
      <LearningFlow
        token={token}
        locale={locale}
        preferredLanguage={language}
        pathMode={pathMode}
        onPathModeChange={onPathModeChange}
        initialIntent={initialIntent}
        onIntentHandled={onIntentHandled}
        onFocusedChange={handleFocusedChange}
        onAnswerFocus={onAnswerFocus}
        onExerciseChange={onExerciseChange}
        onPractice={onPractice}
      />
    </View>
  );
}
