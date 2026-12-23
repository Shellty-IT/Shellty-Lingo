import { useState } from "react";
import { ActivityIndicator, Pressable, Text } from "react-native";
import { radii, spacing, typography } from "@shellty/ui";
import { createThemedStyles, useTheme } from "./theme";

export function PrimaryButton({
  label,
  accessibilityLabel = label,
  onPress,
  disabled = false,
  loading = false,
  brand = false,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  brand?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const inactive = disabled || loading;
  const ink = brand ? colors.brandPanel : colors.textOnPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: inactive, busy: loading }}
      aria-busy={loading}
      disabled={inactive}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.button,
        brand && styles.brand,
        pressed && styles.pressed,
        focused && styles.focused,
        inactive && styles.disabled,
      ]}
    >
      {loading ? <ActivityIndicator color={ink} size="small" /> : null}
      <Text style={[styles.label, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors) => ({
  button: {
    minHeight: 54,
    alignSelf: "stretch",
    flexDirection: "row",
    gap: spacing[2],
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.lg,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: "transparent",
    borderBottomColor: colors.actionPrimaryEdge,
    backgroundColor: colors.actionPrimary,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    marginTop: spacing[2],
  },
  brand: {
    backgroundColor: colors.brandCyan,
    borderBottomColor: "#086D91",
  },
  pressed: { transform: [{ translateY: 2 }], opacity: 0.9 },
  focused: { borderColor: colors.focus, borderBottomColor: colors.focus },
  disabled: { opacity: 0.55 },
  label: { ...typography.title, flexShrink: 1, textAlign: "center" },
}));
