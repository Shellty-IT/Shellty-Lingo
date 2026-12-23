import { Pressable, Text, View } from "react-native";
import type { TranslationMap } from "@shellty/i18n";

import type { Tab } from "./types";
import { useStyles } from "./styles";
import { ShelltyIcon, type ShelltyIconName } from "../ui/shellty-icon";

export function NavBar({
  tab,
  onSelect,
  aiAvailable,
  copy,
}: {
  tab: Tab;
  onSelect: (tab: Tab) => void;
  aiAvailable: boolean;
  copy: TranslationMap;
}) {
  const styles = useStyles();
  const items: Array<[Tab, ShelltyIconName, string]> = [
    ["today", "home", copy.today],
    ["learn", "learn", copy.learn],
    ["chat", "practice", copy.practice],
    ["progress", "progress", copy.progress],
    ["profile", "profile", copy.profile],
  ];
  return (
    <View style={styles.nav} accessibilityRole="tablist">
      {items.map(([name, icon, label]) => (
        <Pressable
          key={name}
          accessibilityRole="tab"
          accessibilityLabel={label}
          aria-selected={tab === name}
          accessibilityState={{
            selected: tab === name,
            disabled: name === "chat" && !aiAvailable,
          }}
          disabled={name === "chat" && !aiAvailable}
          style={({ pressed }) => [
            styles.navItem,
            pressed && styles.navPressed,
            name === "chat" && !aiAvailable && styles.navDisabled,
          ]}
          onPress={() => onSelect(name)}
        >
          <View
            style={[styles.navIcon, tab === name && styles.navIconActive]}
            accessible={false}
          >
            <ShelltyIcon name={icon} size={35} active={tab === name} />
          </View>
          <Text style={[styles.navLabel, tab === name && styles.navActive]}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
