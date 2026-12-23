import { Text, View } from "react-native";
import { useState } from "react";
import type { TranslationMap } from "@shellty/i18n";
import type { LessonCompletionResult } from "@shellty/api-contracts";
import { CorrectionPractice } from "./correction-practice";

import { PrimaryButton, SmallButton } from "./shared";
import { useStyles } from "./styles";
import { MajaPortrait } from "../ui/learning-illustrations";

export function SummaryView({
  token,
  summary,
  lessonTitle,
  lessonGoal,
  exerciseCount,
  copy,
  onContinue,
  onNextLesson,
  onOpenReviews,
  onPractice,
  onComfort,
}: {
  token?: string;
  summary: {
    score: number;
    dueReviews: number;
    unresolvedCount?: number;
    independentlyCorrect?: number;
    xpEarned?: number;
    corrections?: LessonCompletionResult["corrections"];
  };
  lessonTitle: string;
  lessonGoal?: string;
  exerciseCount: number;
  copy: TranslationMap;
  onContinue: () => void;
  onNextLesson?: () => void;
  onOpenReviews?: () => void;
  onPractice?: () => void;
  onComfort?: (rating: number) => void;
}) {
  const styles = useStyles();
  const [rated, setRated] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const correction = summary.corrections?.find((item) => item.canCorrect);
  return (
    <View style={styles.summary}>
      <MajaPortrait scene="summary" width={96} />
      <Text style={styles.badge}>{copy.lessonComplete}</Text>
      <Text style={styles.summaryTitle}>{lessonTitle}</Text>
      {lessonGoal ? <Text style={styles.detail}>{lessonGoal}</Text> : null}
      <View style={styles.summaryCircle}>
        <Text style={styles.summaryScore}>
          {summary.unresolvedCount === exerciseCount
            ? "—"
            : `${Math.round(summary.score * 100)}%`}
        </Text>
        <Text style={styles.summaryScoreLabel}>{copy.score}</Text>
      </View>
      <View style={styles.summaryMetrics}>
        <View style={styles.summaryMetric}>
          <Text style={styles.summaryMetricValue}>{exerciseCount}</Text>
          <Text style={styles.summaryMetricLabel}>
            {copy.exercisesCompleted}
          </Text>
        </View>
        <View style={styles.summaryMetric}>
          <Text style={styles.summaryMetricValue}>{summary.dueReviews}</Text>
          <Text style={styles.summaryMetricLabel}>{copy.reviewsReady}</Text>
        </View>
      </View>
      {summary.unresolvedCount ? (
        <Text style={styles.detail}>
          {copy.unresolvedSummary.replace(
            "{count}",
            String(summary.unresolvedCount),
          )}
        </Text>
      ) : null}
      {summary.independentlyCorrect !== undefined ? (
        <Text style={styles.detail}>
          {copy.independentSummary.replace(
            "{count}",
            String(summary.independentlyCorrect),
          )}
        </Text>
      ) : null}
      {summary.corrections?.map((item) => (
        <View key={item.attemptId} style={styles.options}>
          <Text style={styles.optionTitle}>{item.prompt}</Text>
          <Text style={styles.detail}>{item.explanation}</Text>
        </View>
      ))}
      {token && correction ? (
        <CorrectionPractice
          key={correction.attemptId}
          token={token}
          attemptId={correction.attemptId}
          copy={copy}
          onBusy={setCorrecting}
        />
      ) : null}
      {summary.xpEarned ? (
        <Text style={styles.detail}>+{summary.xpEarned} XP</Text>
      ) : null}
      {onComfort ? (
        <View style={styles.options}>
          <Text style={styles.detail}>
            {rated ? copy.learningComfortSaved : copy.learningComfortQuestion}
          </Text>
          {!rated ? (
            <View style={styles.ratingRow}>
              {[1, 2, 3, 4, 5].map((rating) => (
                <SmallButton
                  key={rating}
                  label={`${rating}/5`}
                  onPress={() => {
                    setRated(true);
                    onComfort(rating);
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      {summary.dueReviews > 0 && onOpenReviews ? (
        <PrimaryButton
          label={copy.reviews}
          onPress={onOpenReviews}
          disabled={correcting}
        />
      ) : onNextLesson ? (
        <PrimaryButton
          label={copy.continueLesson}
          onPress={onNextLesson}
          disabled={correcting}
        />
      ) : null}
      <SmallButton
        label={copy.backToLearning}
        onPress={onContinue}
        disabled={correcting}
      />
      {onPractice ? (
        <SmallButton
          label={copy.practice}
          onPress={onPractice}
          disabled={correcting}
        />
      ) : null}
    </View>
  );
}
