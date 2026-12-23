import { describe, expect, it, vi } from "vitest";

import { AiProviderChain } from "./ai-provider-chain";

const primary = { name: "primary" };
const backup = { name: "backup" };
const unavailable = () => new Error("unavailable");

describe("AiProviderChain", () => {
  it("falls through to the next provider and reports who served the result", async () => {
    const chain = new AiProviderChain([primary, backup]);
    await expect(
      chain.run(
        (provider) =>
          provider === primary
            ? Promise.reject(new Error("down"))
            : Promise.resolve("ok"),
        unavailable,
      ),
    ).resolves.toEqual({ provider: backup, result: "ok" });
  });

  it("stops calling a provider whose breaker opened and keeps the backup", async () => {
    const chain = new AiProviderChain([primary, backup]);
    const operation = vi.fn((provider: { name: string }) =>
      provider === primary
        ? Promise.reject(new Error("down"))
        : Promise.resolve("ok"),
    );
    for (let turn = 0; turn < 4; turn += 1)
      await chain.run(operation, unavailable);
    const calls = operation.mock.calls.map(([provider]) => provider.name);
    expect(calls.filter((name) => name === "primary")).toHaveLength(3);
    expect(calls.filter((name) => name === "backup")).toHaveLength(4);
  });

  it("surfaces the last provider error, and unavailability without providers", async () => {
    await expect(
      new AiProviderChain([primary]).run(
        () => Promise.reject(new Error("down")),
        unavailable,
      ),
    ).rejects.toThrow("down");
    await expect(
      new AiProviderChain([]).run(() => Promise.resolve("ok"), unavailable),
    ).rejects.toThrow("unavailable");
  });
});
