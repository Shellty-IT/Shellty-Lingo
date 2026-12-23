import { useId } from "react";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { useTheme } from "./theme";

const glyphs = {
  brand: "M21 11h-5.2a2.5 2.5 0 0 0 0 5h2.4a2.5 2.5 0 0 1 0 5H13",
  home: "M9 15.5 17 9l8 6.5M11.5 15.5v8h11v-8M15.5 23.5v-5h3v5",
  learn:
    "M17 13c-2-2-5-2.8-7.5-2.5v10c3-.3 5.7.6 7.5 2.5 1.8-1.9 4.5-2.8 7.5-2.5v-10c-2.5-.3-5.5.5-7.5 2.5v10M20 15h2m-2 3h2",
  practice:
    "M11.5 11.5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-5l-4.5 3v-3h-1.5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2ZM13 16h.1m3.9 0h.1m3.9 0h.1",
  progress: "M10 22.5h14M12 19v-3m5 3v-7m5 7V9.5",
  profile: "M12 23v-.5a5 5 0 0 1 10 0v.5M20 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  review:
    "M24 13h-9a4 4 0 0 0-4 4m10-7 3 3-3 3m-11 5h9a4 4 0 0 0 4-4m-10 1-3 3 3 3",
  thai: "M22 21.5c0-4.5-.2-10-4.4-10-1.8 0-3.3 1.1-4.1 2.5l-2.4-1.5m1.3 8.9v-4.1l3-3m-4.8 7.2h4.7m4.7 0h3.8",
  clock: "M17 12.5V17l3 1.8M24 17a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  target:
    "M23.7 17a6.7 6.7 0 1 1-13.4 0 6.7 6.7 0 0 1 13.4 0Zm-3.7 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  award:
    "m17 9.5 2.1 4.3 4.8.7-3.5 3.4.8 4.8-4.2-2.3-4.2 2.3.8-4.8-3.5-3.4 4.8-.7Z",
  streak:
    "M17.4 9.5c.3 3.3-2.1 4.2-2.1 7 .1.9.6 1.4 1.6 1.6.2-1.4 1-2.5 2.2-3.4 2.1 1.3 3 2.6 3 4.4a5.1 5.1 0 1 1-10.2 0c0-3.8 3.1-5.6 5.5-9.6Z",
} as const;

export type ShelltyIconName = keyof typeof glyphs;

export function ShelltyIcon({
  name,
  size = 36,
  active = false,
  onDark = false,
}: {
  name: ShelltyIconName;
  size?: number;
  active?: boolean;
  onDark?: boolean;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const { colors, mode } = useTheme();
  const dark = onDark || mode === "dark";
  const rich = active || onDark;
  const edge = dark ? colors.brandCyan : colors.textAction;
  const ink = rich ? edge : colors.textSecondary;
  const fillTop = onDark
    ? "#183A5B"
    : rich
      ? colors.surfaceBlueRaised
      : colors.backgroundCard;
  const fillBottom = onDark
    ? "#11243B"
    : rich
      ? colors.surfaceBlue
      : colors.backgroundApp;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 34 34"
      accessible={false}
      aria-hidden
    >
      <Defs>
        <LinearGradient id={id} x1="0%" y1="0%" x2="80%" y2="100%">
          <Stop offset="0%" stopColor={fillTop} />
          <Stop offset="100%" stopColor={fillBottom} />
        </LinearGradient>
      </Defs>
      <Path
        d="M15.1 2.1a3.8 3.8 0 0 1 3.8 0l10.2 5.9a3.8 3.8 0 0 1 1.9 3.3v11.4a3.8 3.8 0 0 1-1.9 3.3l-10.2 5.9a3.8 3.8 0 0 1-3.8 0L4.9 26A3.8 3.8 0 0 1 3 22.7V11.3A3.8 3.8 0 0 1 4.9 8Z"
        fill={`url(#${id})`}
        stroke={rich ? edge : colors.borderDefault}
        strokeWidth={rich ? 1.2 : 1}
      />
      <G opacity={rich ? 0.72 : 0.46} stroke={edge} strokeWidth={0.85}>
        <Path
          d="M17 3.2v3l-4.2 2.4M28.9 9.3l-4 2.2m-21 8.3h3l2.6 2.6M29.8 21h-3.1l-2 2m-7.6 7.7v-3l-3-1.6"
          fill="none"
        />
        <Circle cx="12.3" cy="8.9" r="0.9" fill={fillTop} />
        <Circle cx="24.3" cy="23.4" r="0.9" fill={fillTop} />
      </G>
      <Path
        d={glyphs[name]}
        fill="none"
        stroke={ink}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {rich ? (
        <Circle
          cx="28.2"
          cy="6.8"
          r="1.6"
          fill={dark ? colors.brandCyan : colors.textViolet}
        />
      ) : null}
    </Svg>
  );
}
