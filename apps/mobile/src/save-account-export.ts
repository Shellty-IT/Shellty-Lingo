import { Directory } from "expo-file-system";
import { Platform } from "react-native";
import type { AccountExportResponse } from "@shellty/api-contracts";

export async function saveAccountExport(result: AccountExportResponse) {
  if (result.status !== "completed" || !result.data)
    throw new Error("Account export is unavailable.");

  const name = `shellty-lingo-${result.id}.json`;
  const content = JSON.stringify(result.data, null, 2);
  if (Platform.OS !== "web") {
    const directory = await Directory.pickDirectoryAsync();
    directory.createFile(name, "application/json").write(content);
    return;
  }

  const url = URL.createObjectURL(
    new Blob([content], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
