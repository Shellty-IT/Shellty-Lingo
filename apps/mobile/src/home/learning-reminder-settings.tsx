import { useState } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import type {
  InterfaceLocale,
  NotificationPreferenceContract,
} from "@shellty/api-contracts";
import type { TranslationMap } from "@shellty/i18n";
import { deviceTimeZone } from "../device-time-zone";
import { ApiRequestError } from "../api";
import { registerLearningPush } from "../learning-push";
import { useToggleNotification } from "../queries/operations";
import { PrimaryButton } from "../ui/primary-button";
import { useStyles } from "./styles";
import { useTheme } from "../ui/theme";

export function LearningReminderSettings({
  preference,
  canEnable,
  token,
  locale,
  copy,
}: {
  preference: NotificationPreferenceContract;
  canEnable: boolean;
  token: string;
  locale: InterfaceLocale;
  copy: TranslationMap;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const mutation = useToggleNotification(token);
  const [enabled, setEnabled] = useState(preference.enabled);
  const [time, setTime] = useState(preference.localTime);
  const [start, setStart] = useState(preference.quietHours.start);
  const [end, setEnd] = useState(preference.quietHours.end);
  const [days, setDays] = useState(
    preference.weekdays ?? [1, 2, 3, 4, 5, 6, 7],
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const timezone = deviceTimeZone();
  const weekday = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    timeZone: "UTC",
  });

  const save = async () => {
    if (saving) return;
    const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (
      !days.length ||
      ![time, start, end].every((value) => validTime.test(value))
    ) {
      setMessage(copy.reminderInvalidSchedule);
      return;
    }
    setSaving(true);
    setMessage(undefined);
    try {
      let pushToken: string | undefined;
      if (enabled) {
        try {
          pushToken = await registerLearningPush();
        } catch {
          setMessage(copy.reminderPushFailed);
          return;
        }
      }
      await mutation.mutateAsync({
        kind: "learning_reminder",
        enabled,
        localTime: time,
        timezone,
        quietHoursStart: start,
        quietHoursEnd: end,
        weekdays: days,
        pushToken,
      });
      setMessage(copy.reminderSaved);
    } catch (error) {
      setMessage(
        error instanceof ApiRequestError &&
          error.code === "REMINDER_NEEDS_ACTIVITY"
          ? copy.reminderUnlock
          : error instanceof ApiRequestError &&
              error.code === "REMINDER_IN_QUIET_HOURS"
            ? copy.reminderQuietConflict
            : copy.reminderSaveFailed,
      );
    } finally {
      setSaving(false);
    }
  };

  const timeInput = (
    label: string,
    value: string,
    onChangeText: (value: string) => void,
  ) => (
    <View style={styles.grow}>
      <Text style={styles.cardDetail}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        editable={!saving}
        maxLength={5}
        placeholder="HH:MM"
        placeholderTextColor={colors.textPlaceholder}
        style={styles.reminderInput}
      />
    </View>
  );

  return (
    <View style={styles.info}>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={copy.reminderLearning}
        aria-checked={enabled}
        accessibilityState={{
          checked: enabled,
          disabled: saving || (!canEnable && !enabled),
        }}
        disabled={saving || (!canEnable && !enabled)}
        onPress={() => setEnabled(!enabled)}
        style={styles.settingRow}
      >
        <Text style={[styles.cardTitle, styles.grow]}>
          {copy.reminderLearning}
        </Text>
        <View style={[styles.switchTrack, enabled && styles.switchTrackActive]}>
          <View
            style={[styles.switchThumb, enabled && styles.switchThumbActive]}
          />
        </View>
      </Pressable>
      {!canEnable ? (
        <Text style={styles.cardDetail}>{copy.reminderUnlock}</Text>
      ) : null}
      {enabled ? (
        <>
          {timeInput(copy.reminderTime, time, setTime)}
          <Text style={styles.cardDetail}>{timezone}</Text>
          <View style={styles.themeOptions}>
            {Array.from({ length: 7 }, (_, index) => index + 1).map((day) => {
              const selected = days.includes(day);
              const label = weekday.format(
                new Date(Date.UTC(2026, 0, 4 + day)),
              );
              return (
                <Pressable
                  key={day}
                  accessibilityRole="checkbox"
                  accessibilityLabel={label}
                  aria-checked={selected}
                  accessibilityState={{ checked: selected, disabled: saving }}
                  disabled={saving}
                  onPress={() =>
                    setDays((current) =>
                      selected
                        ? current.filter((item) => item !== day)
                        : [...current, day],
                    )
                  }
                  style={[
                    styles.themeOption,
                    styles.reminderDayOption,
                    selected && styles.themeOptionActive,
                  ]}
                >
                  <Text style={styles.themeLabel}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.themeOptions}>
            {timeInput(copy.reminderQuietStart, start, setStart)}
            {timeInput(copy.reminderQuietEnd, end, setEnd)}
          </View>
          {Platform.OS === "web" ? (
            <Text style={styles.cardDetail}>{copy.reminderNativeDelivery}</Text>
          ) : null}
        </>
      ) : null}
      {enabled || preference.enabled ? (
        <PrimaryButton
          label={copy.reminderSave}
          disabled={saving}
          loading={saving}
          onPress={() => void save()}
        />
      ) : null}
      {message ? (
        <Text accessibilityLiveRegion="polite" style={styles.cardDetail}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}
