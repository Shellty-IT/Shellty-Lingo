"use client";

import { useRef, useState } from "react";
import type { SessionResponse } from "@shellty/api-contracts";

export const apiUrl =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/v1";

const apiError = async (response: Response): Promise<string> => {
  try {
    const body = (await response.json()) as {
      error?: { message?: string; correlationId?: string };
    };
    if (body.error?.message)
      return `${body.error.message}${
        body.error.correlationId ? ` (ID: ${body.error.correlationId})` : ""
      }`;
  } catch {
    // A stable fallback keeps upstream HTML errors out of the interface.
  }
  return `API zwróciło błąd ${response.status}.`;
};

const isStaffSession = (value: SessionResponse): boolean =>
  value.user.role === "editor" || value.user.role === "admin";

const postJson = (path: string, body: unknown) =>
  fetch(`${apiUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

export function useStaffSession() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const sessionRef = useRef<SessionResponse | null>(null);
  const refreshRef = useRef<Promise<SessionResponse> | null>(null);

  const rememberSession = (value: SessionResponse | null) => {
    sessionRef.current = value;
    setSession(value);
  };

  const perform = (path: string, accessToken: string, init: RequestInit = {}) =>
    fetch(`${apiUrl}${path}`, {
      ...init,
      headers: {
        accept: "application/json",
        authorization: `Bearer ${accessToken}`,
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...init.headers,
      },
    });

  const request = async <T>(
    path: string,
    init: RequestInit = {},
  ): Promise<T> => {
    let current = sessionRef.current;
    if (!current) throw new Error("Sesja wygasła. Zaloguj się ponownie.");
    let response = await perform(path, current.accessToken, init);
    if (response.status === 401) {
      const latest = sessionRef.current;
      if (latest && latest.refreshToken !== current.refreshToken) {
        current = latest;
      } else {
        // Workspace and report requests run in parallel. Share one refresh so
        // rotating the same token twice cannot trigger reuse detection and
        // revoke the newly issued session family.
        refreshRef.current ??= (async () => {
          const refreshed = await postJson("/auth/refresh", {
            refreshToken: current.refreshToken,
          });
          if (!refreshed.ok)
            throw new Error("Sesja wygasła. Zaloguj się ponownie.");
          return (await refreshed.json()) as SessionResponse;
        })().finally(() => {
          refreshRef.current = null;
        });
        try {
          current = await refreshRef.current;
        } catch (reason) {
          rememberSession(null);
          throw reason;
        }
      }
      if (!isStaffSession(current)) {
        rememberSession(null);
        throw new Error("Konto nie ma dostępu do panelu.");
      }
      rememberSession(current);
      response = await perform(path, current.accessToken, init);
    }
    if (!response.ok) throw new Error(await apiError(response));
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  };

  const signIn = async (email: string, password: string) => {
    try {
      const response = await postJson("/auth/login", { email, password });
      if (!response.ok) throw new Error(await apiError(response));
      const next = (await response.json()) as SessionResponse;
      if (!isStaffSession(next)) {
        void postJson("/auth/logout", { refreshToken: next.refreshToken });
        throw new Error("To konto nie ma roli editor ani admin.");
      }
      rememberSession(next);
    } catch (reason) {
      rememberSession(null);
      throw reason;
    }
  };

  const signOut = async () => {
    const current = sessionRef.current;
    rememberSession(null);
    if (current)
      await postJson("/auth/logout", {
        refreshToken: current.refreshToken,
      }).catch(() => undefined);
  };

  return { session, request, signIn, signOut };
}
