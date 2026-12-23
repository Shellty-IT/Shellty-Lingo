import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { describe, expect, it } from "vitest";

const profiles = JSON.parse(
  readFileSync(new URL("../eas.json", import.meta.url), "utf8"),
) as {
  build: Record<string, { channel: string; env: Record<string, string> }>;
};

describe("mobile release environments", () => {
  it.each(["development", "staging", "beta"])(
    "%s keeps test writes away from production",
    (name) => {
      const profile = profiles.build[name]!;
      const production = profiles.build.production!;
      const url = new URL(profile.env.EXPO_PUBLIC_API_URL!);
      expect(url.protocol).toBe("https:");
      expect(url.origin).not.toBe(
        new URL(production.env.EXPO_PUBLIC_API_URL!).origin,
      );
      expect(profile.channel).not.toBe(production.channel);
    },
  );
});
