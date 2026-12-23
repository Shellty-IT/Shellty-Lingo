import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type {
  ConversationScenario,
  ConversationSessionResponse,
  ConversationSummary,
  ConversationTurnResponse,
  CorrectionMode,
  CourseLanguage,
  InterfaceLocale,
  ProgressDashboardResponse,
  ThaiPathResponse,
  TodayPlanResponse,
  VoiceConversationTurnResponse,
} from "@shellty/api-contracts";

import { apiRequest } from "../api";

export function invalidateActivity(client: QueryClient, token: string) {
  void client.invalidateQueries({ queryKey: ["growth", "today", token] });
  void client.invalidateQueries({ queryKey: ["growth", "progress", token] });
  void client.invalidateQueries({ queryKey: ["operations", "privacy", token] });
}

export function useTodayPlan(
  token: string,
  language: CourseLanguage,
  locale: InterfaceLocale,
) {
  return useQuery({
    queryKey: ["growth", "today", token, language, locale],
    queryFn: () =>
      apiRequest<TodayPlanResponse>(
        `/growth/today?language=${language}&locale=${locale}`,
        { token },
      ),
  });
}

export function useProgress(
  token: string,
  language: CourseLanguage,
  locale: InterfaceLocale,
) {
  return useQuery({
    queryKey: ["growth", "progress", token, language, locale],
    queryFn: () =>
      apiRequest<ProgressDashboardResponse>(
        `/growth/progress?language=${language}&locale=${locale}`,
        { token },
      ),
  });
}

export function useUpdateWeeklyGoal(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { language: CourseLanguage; days: number }) =>
      apiRequest<{ weeklyGoalDays: number }>("/growth/weekly-goal", {
        method: "PATCH",
        token,
        body: input,
      }),
    onSuccess: (_result, input) =>
      queryClient.invalidateQueries({
        queryKey: ["growth", "progress", token, input.language],
      }),
  });
}

export function useScenarios(token: string, language: CourseLanguage) {
  return useQuery({
    queryKey: ["growth", "scenarios", token, language],
    queryFn: () =>
      apiRequest<ConversationScenario[]>(
        `/growth/conversations/scenarios?language=${language}`,
        { token },
      ),
  });
}

export function useThaiPath(
  token: string,
  locale: InterfaceLocale,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["growth", "thai-path", token, locale],
    queryFn: () =>
      apiRequest<ThaiPathResponse>(`/growth/thai/path?locale=${locale}`, {
        token,
      }),
    enabled,
  });
}

export function useToggleTransliteration(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) =>
      apiRequest("/growth/thai/transliteration", {
        method: "PATCH",
        token,
        body: { enabled },
      }),
    // Optimistic: the toggle must flip instantly, matching the prior
    // behaviour of updating local state before the PATCH resolved.
    onMutate: async (enabled) => {
      await queryClient.cancelQueries({
        queryKey: ["growth", "thai-path", token],
      });
      const previous = queryClient.getQueriesData<ThaiPathResponse>({
        queryKey: ["growth", "thai-path", token],
      });
      queryClient.setQueriesData<ThaiPathResponse | undefined>(
        { queryKey: ["growth", "thai-path", token] },
        (current) =>
          current
            ? {
                ...current,
                transliterationVisible: enabled,
                transliterationFadePercent: enabled ? 100 : 0,
              }
            : current,
      );
      return { previous };
    },
    onError: (_error, _enabled, context) =>
      context?.previous.forEach(([key, value]) =>
        queryClient.setQueryData(key, value),
      ),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: ["growth", "thai-path", token],
      }),
  });
}

export function useStartConversation(token: string) {
  return useMutation({
    mutationFn: (input: {
      language: CourseLanguage;
      scenarioId: string;
      correctionMode: CorrectionMode;
      idempotencyKey: string;
      lessonSessionId?: string;
    }) =>
      apiRequest<ConversationSessionResponse>("/growth/conversations", {
        method: "POST",
        token,
        body: input,
      }),
  });
}

export function useConversation(token: string, conversationId: string | null) {
  return useQuery({
    queryKey: ["growth", "conversation", token, conversationId],
    queryFn: () =>
      apiRequest<ConversationSessionResponse>(
        `/growth/conversations/${conversationId}`,
        { token },
      ),
    enabled: Boolean(conversationId),
  });
}

export function useSendMessage(token: string, conversationId: string) {
  return useMutation({
    mutationFn: (input: { text: string; idempotencyKey: string }) =>
      apiRequest<ConversationTurnResponse>(
        `/growth/conversations/${conversationId}/messages`,
        { method: "POST", token, body: input },
      ),
  });
}

export function useSendVoiceMessage(token: string, conversationId: string) {
  return useMutation({
    mutationFn: (input: {
      audioBase64: string;
      mimeType: "audio/m4a" | "audio/webm" | "audio/3gpp";
      idempotencyKey: string;
    }) =>
      apiRequest<VoiceConversationTurnResponse>(
        `/growth/conversations/${conversationId}/voice`,
        { method: "POST", token, body: input },
      ),
  });
}

export function useCompleteConversation(token: string, conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (locale: InterfaceLocale) =>
      apiRequest<ConversationSummary>(
        `/growth/conversations/${conversationId}/complete`,
        { method: "POST", token, body: { locale } },
      ),
    onSuccess: () => invalidateActivity(queryClient, token),
  });
}

export function useReportConversation(token: string, conversationId: string) {
  return useMutation({
    mutationFn: () =>
      apiRequest(`/growth/conversations/${conversationId}/reports`, {
        method: "POST",
        token,
        body: { reason: "quality" },
      }),
  });
}
