import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { apiRequest } from "./api";
import type { LearningPushTarget } from "./learning-push";

const deviceKey = "shellty.learningPushToken.v1";

export async function registerLearningPush(): Promise<string> {
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("learning", {
      name: "Shellty Lingo",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted
    ? current
    : await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error("Notification permission denied.");
  const eas: unknown = Constants.expoConfig?.extra?.eas;
  const projectId =
    Constants.easConfig?.projectId ??
    (eas &&
    typeof eas === "object" &&
    "projectId" in eas &&
    typeof eas.projectId === "string"
      ? eas.projectId
      : undefined);
  if (!projectId) throw new Error("Expo project is missing.");
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  await SecureStore.setItemAsync(deviceKey, data);
  return data;
}

export async function revokeLearningPush(token: string): Promise<void> {
  const pushToken = await SecureStore.getItemAsync(deviceKey);
  if (!pushToken) return;
  await apiRequest("/operations/notifications/device", {
    method: "DELETE",
    token,
    body: { pushToken },
  });
  await SecureStore.deleteItemAsync(deviceKey);
}

export function watchLearningPush(
  userId: string,
  open: (target: LearningPushTarget) => void,
) {
  const belongsToUser = (data: Record<string, unknown> | undefined) =>
    data?.kind === "learning_reminder" && data.userId === userId;
  Notifications.setNotificationHandler({
    handleNotification: (notification) => {
      const show = belongsToUser(notification.request.content.data);
      return Promise.resolve({
        shouldShowBanner: show,
        shouldShowList: show,
        shouldPlaySound: false,
        shouldSetBadge: false,
      });
    },
  });
  const handle = (response: Notifications.NotificationResponse) => {
    const data = response.notification.request.content.data;
    if (
      !data ||
      !belongsToUser(data) ||
      (data.language !== "en" && data.language !== "th") ||
      (data.action !== "today" && data.action !== "reviews")
    )
      return;
    Notifications.clearLastNotificationResponse();
    open({ language: data.language, action: data.action });
  };
  const subscription =
    Notifications.addNotificationResponseReceivedListener(handle);
  const last = Notifications.getLastNotificationResponse();
  if (last) handle(last);
  return () => {
    subscription.remove();
    Notifications.setNotificationHandler(null);
  };
}
