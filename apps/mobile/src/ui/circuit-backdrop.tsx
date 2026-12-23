import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import { useTheme } from "./theme";

export function CircuitBackdrop() {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const { colors, mode } = useTheme();
  if (mode === "highContrast") return null;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible={false}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 420 300"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
      >
        <Defs>
          <LinearGradient id={id} x1="10%" y1="100%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={colors.brandPanel} stopOpacity={0} />
            <Stop offset="45%" stopColor="#06375D" stopOpacity={0.46} />
            <Stop offset="78%" stopColor="#164E87" stopOpacity={0.72} />
            <Stop offset="100%" stopColor="#513D9C" stopOpacity={0.76} />
          </LinearGradient>
        </Defs>
        <Rect width="420" height="300" fill={`url(#${id})`} />
        <G
          fill="none"
          stroke={colors.brandCyan}
          strokeWidth={0.8}
          opacity={0.24}
        >
          <Path d="m295-16 81 47v94l-81 47-81-47V31Zm0 26 59 34v68l-59 34-59-34V44Z" />
          <Path d="M420 60h-31l-21 21h-24m76 11h-25l-28 28h-14m67 21h-19l-33 33h-30M295 172v17l-17 17h-34m-30-99h-37l-18 18h-29" />
          <Circle cx="343" cy="81" r="2.5" />
          <Circle cx="337" cy="174" r="2.5" />
          <Circle cx="243" cy="206" r="2.5" />
          <Circle cx="129" cy="125" r="2.5" />
        </G>
      </Svg>
    </View>
  );
}
