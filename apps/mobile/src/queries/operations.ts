import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AccountExportResponse,
  NotificationKind,
  NotificationPreferenceContract,
  PrivacySettingsResponse,
} from "@shellty/api-contracts";

import { apiRequest } from "../api";
import { saveAccountExport } from "../save-account-export";

export function usePrivacySettings(token: string) {
  return useQuery({
    queryKey: ["operations", "privacy", token],
    queryFn: () =>
      apiRequest<PrivacySettingsResponse>("/operations/privacy", { token }),
  });
}

export function useToggleNotification(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      kind: NotificationKind;
      enabled: boolean;
      localTime: string;
      timezone: string;
      quietHoursStart: string;
      quietHoursEnd: string;
      weekdays?: number[];
      pushToken?: string;
    }) =>
      apiRequest<NotificationPreferenceContract>("/operations/notifications", {
        method: "PATCH",
        token,
        body: input,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData<PrivacySettingsResponse | undefined>(
        ["operations", "privacy", token],
        (current) =>
          current
            ? {
                ...current,
                preferences: current.preferences.map((item) =>
                  item.kind === updated.kind ? updated : item,
                ),
              }
            : current,
      );
    },
  });
}

export function useRequestDataExport(token: string, userId: string) {
  return useMutation({
    mutationFn: async () => {
      const result = await apiRequest<AccountExportResponse>(
        "/auth/me/export",
        {
          method: "POST",
          token,
          expectedUserId: userId,
        },
      );
      await saveAccountExport(result);
    },
  });
}

export function useRequestAccountDeletion(token: string, userId: string) {
  return useMutation({
    mutationFn: () =>
      apiRequest<{ id: string; scheduledFor: string }>("/auth/me", {
        method: "DELETE",
        token,
        expectedUserId: userId,
      }),
  });
}
