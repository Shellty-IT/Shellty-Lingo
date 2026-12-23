import { Pressable, Text } from "react-native";

import { useStyles } from "./styles";

export { PrimaryButton } from "../ui/primary-button";

export function SmallButton({
  label,
  accessibilityLabel = label,
  onPress,
  active = false,
  disabled = false,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.smallButton,
        active && styles.smallButtonActive,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[styles.smallButtonText, active && styles.smallButtonTextActive]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
