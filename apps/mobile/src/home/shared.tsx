import { Text, View } from "react-native";

import { useStyles } from "./styles";
import { ShelltyIcon, type ShelltyIconName } from "../ui/shellty-icon";

export function Metric({
  value,
  label,
  icon,
}: {
  value: number;
  label: string;
  icon: ShelltyIconName;
}) {
  const styles = useStyles();
  return (
    <View style={styles.metric}>
      <ShelltyIcon name={icon} active />
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}
