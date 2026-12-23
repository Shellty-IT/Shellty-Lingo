import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdvancedExamResult,
  AdvancedExamSessionResponse,
  ContextDictionaryResult,
  CourseLanguage,
  ExerciseTutorHintResult,
  InterfaceLocale,
  LearningLevel,
  LearningDashboard,
  LearningSessionResponse,
  LessonCompletionResult,
  PlacementSessionResponse,
  ReviewBatchResponse,
  ReviewAssessment,
  UpdateCourseLevelResponse,
} from "@shellty/api-contracts";

import { apiRequest } from "../api";
import { invalidateActivity } from "./growth";

export function useLearningDashboard(
  token: string,
  preferredLanguage: CourseLanguage,
  interfaceLocale: InterfaceLocale,
) {
  return useQuery({
    queryKey: [
      "learning",
      "dashboard",
      token,
      preferredLanguage,
      interfaceLocale,
    ],
    queryFn: () =>
      apiRequest<LearningDashboard>(
        `/learning/dashboard?language=${preferredLanguage}&interfaceLocale=${interfaceLocale}`,
        { token },
      ),
  });
}

export function useUpdateCourseLevel(token: string) {
  return useMutation({
    mutationFn: (input: { language: CourseLanguage; level: LearningLevel }) =>
      apiRequest<UpdateCourseLevelResponse>("/auth/me/course-level", {
        method: "PATCH",
        token,
        body: input,
      }),
  });
}

export function useStartPlacement(token: string) {
  return useMutation({
    mutationFn: (input: {
      language: CourseLanguage;
      interfaceLocale: InterfaceLocale;
      idempotencyKey: string;
    }) =>
      apiRequest<PlacementSessionResponse>("/learning/placement/start", {
        method: "POST",
        token,
        body: input,
      }),
  });
}

export function useSubmitPlacement(token: string) {
  return useMutation({
    mutationFn: (input: {
      sessionId: string;
      answers: Array<{ questionId: string; selectedOptionId: string }>;
    }) =>
      apiRequest(`/learning/placement/${input.sessionId}/submit`, {
        method: "POST",
        token,
        body: { answers: input.answers },
      }),
  });
}

export function useStartC1Exam(token: string) {
  return useMutation({
    mutationFn: (input: {
      interfaceLocale: InterfaceLocale;
      idempotencyKey: string;
    }) =>
      apiRequest<AdvancedExamSessionResponse>("/learning/c1-exam/start", {
        method: "POST",
        token,
        body: input,
      }),
  });
}

export function useSubmitC1Exam(token: string) {
  return useMutation({
    mutationFn: (input: {
      sessionId: string;
      answers: Array<{ questionId: string; selectedOptionId: string }>;
    }) =>
      apiRequest<AdvancedExamResult>(
        `/learning/c1-exam/${input.sessionId}/submit`,
        {
          method: "POST",
          token,
          body: { answers: input.answers },
        },
      ),
  });
}

export function useStartLesson(token: string) {
  return useMutation({
    mutationFn: (input: {
      courseSlug: string;
      lessonSlug: string;
      moduleSlug?: string;
      interfaceLocale: InterfaceLocale;
      idempotencyKey: string;
    }) =>
      apiRequest<LearningSessionResponse>(
        `/learning/lessons/${input.courseSlug}/${input.lessonSlug}/start`,
        {
          method: "POST",
          token,
          body: {
            idempotencyKey: input.idempotencyKey,
            interfaceLocale: input.interfaceLocale,
            moduleSlug: input.moduleSlug,
          },
        },
      ),
  });
}

export function useExerciseTutorHint(token: string) {
  return useMutation({
    mutationFn: (input: {
      sessionId: string;
      exerciseId: string;
      learnerDraft?: string;
    }) =>
      apiRequest<ExerciseTutorHintResult>(
        `/learning/sessions/${input.sessionId}/exercises/${input.exerciseId}/hint`,
        {
          method: "POST",
          token,
          body: { learnerDraft: input.learnerDraft },
        },
      ),
  });
}

export function useCompleteLesson(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) =>
      apiRequest<LessonCompletionResult>(
        `/learning/sessions/${sessionId}/complete`,
        { method: "POST", token },
      ),
    onSuccess: () => invalidateActivity(queryClient, token),
  });
}

export function useDictionaryLookup(token: string) {
  return useMutation({
    mutationFn: (input: {
      exerciseId: string;
      selection: string;
      targetLocale: InterfaceLocale;
    }) =>
      apiRequest<ContextDictionaryResult>("/learning/dictionary", {
        method: "POST",
        token,
        body: input,
      }),
  });
}

export function useSaveDictionary(token: string) {
  return useMutation({
    mutationFn: (input: {
      exerciseId: string;
      selection: string;
      targetLocale: InterfaceLocale;
    }) =>
      apiRequest("/learning/dictionary/save", {
        method: "POST",
        token,
        body: input,
      }),
  });
}

export function useReviewBatch(
  token: string,
  language: CourseLanguage,
  interfaceLocale: InterfaceLocale,
  size: 5 | 10,
) {
  return useQuery({
    queryKey: [
      "learning",
      "review-batch",
      token,
      language,
      interfaceLocale,
      size,
    ],
    queryFn: () =>
      apiRequest<ReviewBatchResponse>(
        `/learning/reviews/batch?language=${language}&interfaceLocale=${interfaceLocale}&size=${size}`,
        { token },
      ),
    enabled: false,
  });
}

export function useAssessReview(token: string) {
  return useMutation({
    mutationFn: (input: {
      itemId: string;
      answer: string;
      language: CourseLanguage;
      interfaceLocale: InterfaceLocale;
    }) =>
      apiRequest<ReviewAssessment>(`/learning/reviews/${input.itemId}/assess`, {
        method: "POST",
        token,
        body: input,
      }),
  });
}
